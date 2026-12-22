// The CMS side of artworks. The public side reads through lib/public, which never selects private fields.
import { sql } from "kysely";
import type { Db } from "@/lib/db";
import type { ArtworkStatus } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import type { ArtworkInput } from "./input";
import { slugify, uniqueSlug } from "./slug";

export class NeedsSizeError extends Error {
  constructor() {
    super("a published artwork needs its size");
  }
}

function columns(input: ArtworkInput) {
  return {
    title: input.title,
    year: input.year,
    width_cm: input.widthCm,
    height_cm: input.heightCm,
    support: input.support,
    support_other: input.support === "muu" ? input.supportOther : null,
    media: input.media,
    frame: input.frame,
    frame_width_cm: input.frame ? input.frameWidthCm : null,
    glazing: input.glazing,
    mat: input.mat,
    mat_width_cm: input.mat ? input.matWidthCm : null,
    hangs_both_ways: input.hangsBothWays,
    colours_added: input.coloursAdded,
    colours_removed: input.coloursRemoved,
    colour_note: input.colourNote,
    description: input.description,
    wall_colour: input.wallColour,
    given: input.given,
    given_to: input.given ? input.givenTo : null
  };
}

async function freeSlug(db: Db, title: string, artworkId?: string) {
  const base = slugify(title);
  return uniqueSlug(base, async (slug) => {
    const owner = await db.selectFrom("artwork_slugs").select("artwork_id").where("slug", "=", slug).executeTakeFirst();
    return Boolean(owner && owner.artwork_id !== artworkId);
  });
}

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
      .select(["title", "slug", "status", "revision"])
      .where("id", "=", id)
      .forUpdate()
      .executeTakeFirstOrThrow();
    if (current.revision !== revision) throw new ConflictError();
    if (current.status === "published" && (!input.widthCm || !input.heightCm)) throw new NeedsSizeError();
    let slug = current.slug;
    if (input.title !== current.title && slugify(input.title) !== slugify(current.title)) {
      slug = await freeSlug(trx, input.title, id);
      await trx.insertInto("artwork_slugs").values({ slug, artwork_id: id }).onConflict((oc) => oc.doNothing()).execute();
    }
    await trx
      .updateTable("artworks")
      .set({ ...columns(input), slug, revision: sql<number>`revision + 1`, updated_at: new Date() })
      .where("id", "=", id)
      .execute();
  });
}

export async function setArtworkStatus(db: Db, id: string, status: ArtworkStatus) {
  const artwork = await db
    .selectFrom("artworks")
    .select(["width_cm", "height_cm", "published_at"])
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
  if (status === "published" && (!artwork.width_cm || !artwork.height_cm)) throw new NeedsSizeError();
  await db
    .updateTable("artworks")
    .set({
      status,
      published_at: status === "published" && !artwork.published_at ? new Date() : artwork.published_at,
      revision: sql<number>`revision + 1`,
      updated_at: new Date()
    })
    .where("id", "=", id)
    .execute();
}

/** Moves to the bin (or back). Nothing is erased: the artwork, its photos and their originals all stay. */
export async function binArtwork(db: Db, id: string, inBin: boolean) {
  await db
    .updateTable("artworks")
    .set({ deleted_at: inBin ? new Date() : null, revision: sql<number>`revision + 1` })
    .where("id", "=", id)
    .execute();
}

export async function binPhoto(db: Db, photoId: string, inBin: boolean) {
  await db.transaction().execute(async (trx) => {
    const photo = await trx
      .selectFrom("artwork_photos")
      .select(["artwork_id", "is_main"])
      .where("id", "=", photoId)
      .executeTakeFirstOrThrow();
    if (inBin) {
      await trx.updateTable("artwork_photos").set({ deleted_at: new Date(), is_main: false }).where("id", "=", photoId).execute();
      if (photo.is_main) {
        // The next photo in order becomes the main one.
        const next = await trx
          .selectFrom("artwork_photos")
          .select("id")
          .where("artwork_id", "=", photo.artwork_id)
          .where("deleted_at", "is", null)
          .orderBy("sort_order")
          .executeTakeFirst();
        if (next) await trx.updateTable("artwork_photos").set({ is_main: true }).where("id", "=", next.id).execute();
      }
    } else {
      const main = await trx
        .selectFrom("artwork_photos")
        .select("id")
        .where("artwork_id", "=", photo.artwork_id)
        .where("is_main", "=", true)
        .where("deleted_at", "is", null)
        .executeTakeFirst();
      await trx.updateTable("artwork_photos").set({ deleted_at: null, is_main: !main }).where("id", "=", photoId).execute();
    }
  });
}

export async function makeMainPhoto(db: Db, photoId: string) {
  await db.transaction().execute(async (trx) => {
    const photo = await trx
      .selectFrom("artwork_photos")
      .select("artwork_id")
      .where("id", "=", photoId)
      .where("deleted_at", "is", null)
      .executeTakeFirstOrThrow();
    await trx.updateTable("artwork_photos").set({ is_main: false }).where("artwork_id", "=", photo.artwork_id).execute();
    await trx.updateTable("artwork_photos").set({ is_main: true }).where("id", "=", photoId).execute();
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
