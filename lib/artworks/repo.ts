// The CMS side of artworks. The public side reads through lib/public, which never selects private fields.
import { sql } from "kysely";
import type { Db } from "@/lib/db";
import type { ArtworkStatus } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import type { ArtworkInput } from "./input";
import { columns, freeSlug, NeedsSizeError, writeArtworkColumns } from "./columns";
import { changePhotoPlan, publishArtwork, rejoinPendingPhoto, unpublishArtwork } from "./pending";

export { NeedsSizeError };

export async function createArtwork(db: Db, input: ArtworkInput): Promise<string> {
  return db.transaction().execute(async (trx) => {
    const slug = await freeSlug(trx, input.title);
    const last = await trx.selectFrom("artworks").select((eb) => eb.fn.max("sort_order").as("max")).executeTakeFirst();
    const { id } = await trx
      .insertInto("artworks")
      .values({ ...columns(input), slug, sort_order: Number(last?.max ?? 0) + 1, status: "draft" })
      .returning("id")
      .executeTakeFirstOrThrow();
    await trx.insertInto("artwork_slugs").values({ slug, artwork_id: id }).execute();
    return id;
  });
}

/** Saves the form. `revision` is the one the form was loaded at: if someone saved since, nothing is overwritten. */
export async function updateArtwork(db: Db, id: string, revision: number, input: ArtworkInput) {
  await db.transaction().execute(async (trx) => {
    const current = await trx
      .selectFrom("artworks")
      .select(["id", "title", "slug", "status", "revision"])
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirstOrThrow();
    if (current.revision !== revision) throw new ConflictError();
    if (current.status === "published" && (!input.widthCm || !input.heightCm)) throw new NeedsSizeError();
    await writeArtworkColumns(trx, current, input);
  });
}

/** Publishes (applying whatever waits), hides or makes a draft again. See pending.ts. */
export async function setArtworkStatus(db: Db, id: string, status: ArtworkStatus) {
  if (status !== "published") return unpublishArtwork(db, id, status);
  const { revision } = await db.selectFrom("artworks").select("revision").where("id", "=", id).executeTakeFirstOrThrow();
  await publishArtwork(db, id, revision);
}

/** Moves to the bin (or back). Nothing is erased: the artwork, its photos and their originals all stay. */
export async function binArtwork(db: Db, id: string, inBin: boolean) {
  await db
    .updateTable("artworks")
    .set({ deleted_at: inBin ? new Date() : null, revision: sql<number>`revision + 1` })
    .where("id", "=", id)
    .execute();
}

/**
 * Moves a photo to the bin, or brings it back. On a published work, removing waits for Julkaise like any other
 * edit; bringing back is at once (it is a deliberate step from the bin). Nothing is erased.
 */
export async function binPhoto(db: Db, photoId: string, inBin: boolean) {
  const photo = await db.selectFrom("artwork_photos").select(["artwork_id"]).where("id", "=", photoId).executeTakeFirstOrThrow();
  if (inBin) {
    await changePhotoPlan(db, photo.artwork_id, (plan) => {
      const order = plan.order.filter((id) => id !== photoId);
      // The next photo in order becomes the main one.
      return { ...plan, order, main: plan.main === photoId ? (order[0] ?? null) : plan.main };
    });
    return;
  }
  await db.transaction().execute(async (trx) => {
    const main = await trx
      .selectFrom("artwork_photos")
      .select("id")
      .where("artwork_id", "=", photo.artwork_id)
      .where("is_main", "=", true)
      .where("deleted_at", "is", null)
      .executeTakeFirst();
    const last = await trx
      .selectFrom("artwork_photos")
      .select((eb) => eb.fn.max("sort_order").as("max"))
      .where("artwork_id", "=", photo.artwork_id)
      .executeTakeFirst();
    await trx
      .updateTable("artwork_photos")
      .set({ deleted_at: null, is_main: !main, sort_order: Number(last?.max ?? 0) + 1 })
      .where("id", "=", photoId)
      .execute();
    await rejoinPendingPhoto(trx, photo.artwork_id, photoId);
  });
}

export async function makeMainPhoto(db: Db, photoId: string) {
  const photo = await db
    .selectFrom("artwork_photos")
    .select("artwork_id")
    .where("id", "=", photoId)
    .where("deleted_at", "is", null)
    .executeTakeFirstOrThrow();
  await changePhotoPlan(db, photo.artwork_id, (plan) => (plan.order.includes(photoId) ? { ...plan, main: photoId } : plan));
}

/** Puts an artwork's photos in this order (photo ids). Ids that aren't its photos are ignored. */
export async function orderPhotos(db: Db, artworkId: string, photoIds: string[]) {
  await changePhotoPlan(db, artworkId, (plan) => {
    const known = photoIds.filter((id) => plan.order.includes(id));
    return { ...plan, order: [...known, ...plan.order.filter((id) => !known.includes(id))] };
  });
}

/** Moves an artwork one place up or down in her own order. */
export async function moveArtwork(db: Db, id: string, direction: -1 | 1) {
  await db.transaction().execute(async (trx) => {
    const all = await trx
      .selectFrom("artworks")
      .select(["id", "sort_order"])
      .where("deleted_at", "is", null)
      .orderBy("sort_order")
      .execute();
    const index = all.findIndex((a) => a.id === id);
    const other = all[index + direction];
    if (index === -1 || !other) return;
    const self = all[index]!;
    await trx.updateTable("artworks").set({ sort_order: other.sort_order }).where("id", "=", self.id).execute();
    await trx.updateTable("artworks").set({ sort_order: self.sort_order }).where("id", "=", other.id).execute();
  });
}

/**
 * Her own order, as the list shows it after a drag: every work outside the bin, first to last. If the list she
 * dragged in is out of date (a work was added or binned in another window), nothing changes.
 */
export async function reorderArtworks(db: Db, ids: string[]) {
  await db.transaction().execute(async (trx) => {
    const all = await trx.selectFrom("artworks").select("id").where("deleted_at", "is", null).forUpdate().execute();
    const current = new Set(all.map((a) => a.id));
    if (ids.length !== current.size || new Set(ids).size !== ids.length || ids.some((id) => !current.has(id))) {
      throw new ConflictError();
    }
    for (const [index, id] of ids.entries()) {
      await trx.updateTable("artworks").set({ sort_order: index + 1 }).where("id", "=", id).execute();
    }
  });
}

export async function listArtworksForCms(db: Db, inBin = false) {
  return db
    .selectFrom("artworks")
    .leftJoin("artwork_photos", (join) =>
      join.onRef("artwork_photos.artwork_id", "=", "artworks.id").on("artwork_photos.is_main", "=", true).on("artwork_photos.deleted_at", "is", null)
    )
    .leftJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artworks.id",
      "artworks.slug",
      "artworks.title",
      "artworks.year",
      "artworks.status",
      "artworks.given",
      "artworks.deleted_at",
      "photo_renditions.id as rendition_id",
      "photo_renditions.files"
    ])
    .where("artworks.deleted_at", inBin ? "is not" : "is", null)
    .orderBy("artworks.sort_order")
    .execute();
}

export async function getArtworkForCms(db: Db, id: string) {
  const artwork = await db.selectFrom("artworks").selectAll().where("id", "=", id).executeTakeFirst();
  if (!artwork) return undefined;
  const photos = await db
    .selectFrom("artwork_photos")
    .leftJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artwork_photos.id",
      "artwork_photos.is_main",
      "artwork_photos.width",
      "artwork_photos.height",
      "artwork_photos.original_filename",
      "artwork_photos.original_bytes",
      "artwork_photos.deleted_at",
      "photo_renditions.id as rendition_id",
      "photo_renditions.corners",
      "photo_renditions.files",
      "photo_renditions.colours",
      "photo_renditions.palette",
      "photo_renditions.lqip"
    ])
    .where("artwork_photos.artwork_id", "=", id)
    .orderBy("artwork_photos.sort_order")
    .execute();
  return { artwork, photos };
}

export async function listBinnedPhotos(db: Db) {
  return db
    .selectFrom("artwork_photos")
    .innerJoin("artworks", "artworks.id", "artwork_photos.artwork_id")
    .select(["artwork_photos.id", "artwork_photos.original_filename", "artwork_photos.deleted_at", "artworks.title", "artworks.id as artwork_id"])
    .where("artwork_photos.deleted_at", "is not", null)
    .orderBy("artwork_photos.deleted_at", "desc")
    .execute();
}
