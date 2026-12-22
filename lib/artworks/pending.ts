// Edits to a published work wait in `artworks.pending` until she presses Julkaise, so nothing she is still typing
// reaches the public site. The public side reads only the columns; this file is the one place that moves what is
// waiting into them. Drafts and hidden works aren't public, so their edits go straight into the columns.
import { sql } from "kysely";
import type { Db } from "@/lib/db";
import type { ArtworkStatus, PendingEdits } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import { artworkInput, type ArtworkInput } from "./input";
import { NeedsSizeError, writeArtworkColumns } from "./columns";

type Trx = Db;
type ArtworkRow = Awaited<ReturnType<typeof lockArtwork>>;

async function lockArtwork(trx: Trx, id: string) {
  return trx.selectFrom("artworks").selectAll().where("id", "=", id).forUpdate().executeTakeFirstOrThrow();
}

/** The form as the columns hold it, in the shape the editor sends back. */
export function inputFromRow(r: ArtworkRowLike): ArtworkInput {
  return artworkInput.parse({
    title: r.title,
    year: r.year,
    widthCm: r.width_cm,
    heightCm: r.height_cm,
    support: r.support,
    supportOther: r.support_other,
    media: r.media,
    frame: r.frame,
    frameWidthCm: r.frame_width_cm,
    glazing: r.glazing,
    mat: r.mat,
    matWidthCm: r.mat_width_cm,
    hangsBothWays: r.hangs_both_ways,
    coloursAdded: r.colours_added,
    coloursRemoved: r.colours_removed,
    colourNote: r.colour_note,
    description: r.description,
    wallColour: r.wall_colour,
    valoTint: r.valo_tint,
    bandColour: r.band_colour,
    room: r.room,
    given: r.given,
    givenTo: r.given_to
  });
}

export interface ArtworkRowLike {
  title: string;
  year: number | null;
  width_cm: number | null;
  height_cm: number | null;
  support: string;
  support_other: string | null;
  media: string[];
  frame: string | null;
  frame_width_cm: number | null;
  glazing: string;
  mat: boolean;
  mat_width_cm: number | null;
  hangs_both_ways: boolean;
  colours_added: string[];
  colours_removed: string[];
  colour_note: string;
  description: string;
  wall_colour: string | null;
  valo_tint: string | null;
  band_colour: string | null;
  room: Record<string, unknown> | null;
  given: boolean;
  given_to: string | null;
}

/** The form as she sees it in the editor: what is waiting, or else the columns. */
export function effectiveInput(row: ArtworkRowLike & { pending: PendingEdits | null }): ArtworkInput {
  if (row.pending) {
    const parsed = artworkInput.safeParse(row.pending.fields);
    if (parsed.success) return parsed.data;
  }
  return inputFromRow(row);
}

/** The photos as the public sees them now: in order, the main one, each with its current picture. */
async function livePhotoPlan(trx: Trx, artworkId: string): Promise<PendingEdits["photos"]> {
  const photos = await trx
    .selectFrom("artwork_photos")
    .select(["id", "is_main"])
    .where("artwork_id", "=", artworkId)
    .where("deleted_at", "is", null)
    .where("rendition_id", "is not", null)
    .orderBy("sort_order")
    .execute();
  return { order: photos.map((p) => p.id), main: photos.find((p) => p.is_main)?.id ?? null, renditions: {} };
}

async function startPending(trx: Trx, row: ArtworkRow): Promise<PendingEdits> {
  return row.pending ?? { fields: inputFromRow(row), photos: await livePhotoPlan(trx, row.id) };
}

async function writePending(trx: Trx, id: string, pending: PendingEdits | null) {
  const row = await trx
    .updateTable("artworks")
    .set({
      pending: pending ? JSON.stringify(pending) : null,
      revision: sql<number>`revision + 1`,
      updated_at: new Date()
    })
    .where("id", "=", id)
    .returning("revision")
    .executeTakeFirstOrThrow();
  return row.revision;
}

/**
 * Saves the editor's form. `revision` is the one the editor started from: if anything saved since, this throws
 * ConflictError and nothing is overwritten. A published work's edits wait for Julkaise; others go straight in.
 * Never refuses for a missing size: that is checked when she publishes. Returns the new revision.
 */
export async function saveArtworkEdits(db: Db, id: string, revision: number, input: ArtworkInput): Promise<number> {
  return db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, id);
    if (row.revision !== revision) throw new ConflictError();
    if (row.status === "published") {
      const pending = await startPending(trx, row);
      return writePending(trx, id, { ...pending, fields: input });
    }
    return writeArtworkColumns(trx, row, input);
  });
}

/** Arranges the photos as the plan says: order, main photo, new pictures; photos left out go to the bin. */
async function applyPhotoPlan(trx: Trx, artworkId: string, { order, main, renditions }: PendingEdits["photos"]) {
  const photos = await trx
    .selectFrom("artwork_photos")
    .select(["id", "rendition_id"])
    .where("artwork_id", "=", artworkId)
    .where("deleted_at", "is", null)
    .execute();
  // No two main photos even for a moment: the unique index would refuse it.
  await trx.updateTable("artwork_photos").set({ is_main: false }).where("artwork_id", "=", artworkId).execute();
  const now = new Date();
  for (const photo of photos) {
    const index = order.indexOf(photo.id);
    const rendition = renditions[photo.id] ?? photo.rendition_id;
    if (index === -1) {
      // Removed: to the bin, with its newest picture, so bringing it back shows it.
      await trx.updateTable("artwork_photos").set({ deleted_at: now, rendition_id: rendition }).where("id", "=", photo.id).execute();
    } else {
      await trx
        .updateTable("artwork_photos")
        .set({ sort_order: index + 1, rendition_id: rendition, is_main: photo.id === main })
        .where("id", "=", photo.id)
        .execute();
    }
  }
}

/** Moves what is waiting into the columns and the photos. The caller holds the row's lock. */
async function applyPending(trx: Trx, row: ArtworkRow) {
  if (!row.pending) return;
  await writeArtworkColumns(trx, row, effectiveInput(row));
  await applyPhotoPlan(trx, row.id, row.pending.photos);
}

/**
 * Julkaise: the work goes public as the editor shows it. A published work's waiting edits go live; a draft or
 * hidden work becomes published. Needs a size. `revision` guards against another tab, as for saving.
 */
export async function publishArtwork(db: Db, id: string, revision: number): Promise<number> {
  return db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, id);
    if (row.revision !== revision) throw new ConflictError();
    const input = effectiveInput(row);
    if (!input.widthCm || !input.heightCm) throw new NeedsSizeError();
    await applyPending(trx, row);
    const done = await trx
      .updateTable("artworks")
      .set({
        status: "published",
        pending: null,
        published_at: row.published_at ?? new Date(),
        revision: sql<number>`revision + 1`,
        updated_at: new Date()
      })
      .where("id", "=", id)
      .returning("revision")
      .executeTakeFirstOrThrow();
    return done.revision;
  });
}

/**
 * Hides a work, or makes it a draft again. Whatever was waiting is applied at the same moment: it is no longer
 * public, so it has nothing to wait for. Publishing goes through `publishArtwork`.
 */
export async function unpublishArtwork(db: Db, id: string, status: Exclude<ArtworkStatus, "published">) {
  await db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, id);
    await applyPending(trx, row);
    await trx
      .updateTable("artworks")
      .set({ status, pending: null, revision: sql<number>`revision + 1`, updated_at: new Date() })
      .where("id", "=", id)
      .execute();
  });
}

/** Forgets what was waiting. Photos added only while waiting go to the bin, so nothing is lost. */
export async function discardPending(db: Db, id: string, revision: number): Promise<number> {
  return db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, id);
    if (row.revision !== revision) throw new ConflictError();
    if (!row.pending) return row.revision;
    for (const [photoId, renditionId] of Object.entries(row.pending.photos.renditions)) {
      await trx
        .updateTable("artwork_photos")
        .set({ deleted_at: new Date(), rendition_id: renditionId, is_main: false })
        .where("id", "=", photoId)
        .where("rendition_id", "is", null)
        .execute();
    }
    return writePending(trx, id, null);
  });
}

/**
 * Changes the photos as a plan: on a published work the change waits for Julkaise, otherwise it is applied now.
 * `change` gets the plan and returns it changed. Used for the main photo, the order and removing.
 */
export async function changePhotoPlan(
  db: Db,
  artworkId: string,
  change: (plan: PendingEdits["photos"]) => PendingEdits["photos"]
): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, artworkId);
    if (row.status === "published") {
      const pending = await startPending(trx, row);
      await writePending(trx, artworkId, { ...pending, photos: change(pending.photos) });
      return;
    }
    await applyPhotoPlan(trx, artworkId, change(await livePhotoPlan(trx, artworkId)));
    await trx.updateTable("artworks").set({ revision: sql<number>`revision + 1`, updated_at: new Date() }).where("id", "=", artworkId).execute();
  });
}

/**
 * Gives a photo its new picture (a new photo, or a new crop). On a published work the picture waits for Julkaise;
 * the photo row keeps the one the public sees (none, for a new photo). Runs inside the pipeline's transaction.
 */
export async function placePhotoPicture(trx: Trx, artworkId: string, photoId: string, renditionId: string, isNew: boolean) {
  const row = await lockArtwork(trx, artworkId);
  if (row.status === "published") {
    const pending = await startPending(trx, row);
    const order = isNew ? [...pending.photos.order, photoId] : pending.photos.order;
    const main = pending.photos.main ?? (order.includes(photoId) ? photoId : null);
    await writePending(trx, artworkId, {
      ...pending,
      photos: { order, main, renditions: { ...pending.photos.renditions, [photoId]: renditionId } }
    });
    return;
  }
  const hasMain = await trx
    .selectFrom("artwork_photos")
    .select("id")
    .where("artwork_id", "=", artworkId)
    .where("is_main", "=", true)
    .where("deleted_at", "is", null)
    .where("id", "!=", photoId)
    .executeTakeFirst();
  await trx
    .updateTable("artwork_photos")
    .set({ rendition_id: renditionId, ...(isNew ? { is_main: !hasMain } : {}) })
    .where("id", "=", photoId)
    .execute();
  await trx.updateTable("artworks").set({ revision: sql<number>`revision + 1`, updated_at: new Date() }).where("id", "=", artworkId).execute();
}

/** A photo brought back from the bin shows again; on a published work with edits waiting, it joins them. */
export async function rejoinPendingPhoto(trx: Trx, artworkId: string, photoId: string) {
  const row = await lockArtwork(trx, artworkId);
  if (!row.pending || row.pending.photos.order.includes(photoId)) return;
  const photos = row.pending.photos;
  await writePending(trx, artworkId, {
    ...row.pending,
    photos: { ...photos, order: [...photos.order, photoId], main: photos.main ?? photoId }
  });
}

/**
 * Marks a work given to someone (from the hearts page) at once, published or not: it is a deliberate step with its
 * own confirmation. What is waiting gets the same change, so a later Julkaise can't undo it.
 */
export async function markGiven(db: Db, id: string, givenTo: string | null) {
  await db.transaction().execute(async (trx) => {
    const row = await lockArtwork(trx, id);
    const given = { given: true, given_to: givenTo?.trim() ? givenTo.trim().slice(0, 200) : null };
    const pending = row.pending
      ? { ...row.pending, fields: { ...row.pending.fields, given: true, givenTo: given.given_to } }
      : null;
    await trx
      .updateTable("artworks")
      .set({
        ...given,
        pending: pending ? JSON.stringify(pending) : null,
        revision: sql<number>`revision + 1`,
        updated_at: new Date()
      })
      .where("id", "=", id)
      .execute();
  });
}
