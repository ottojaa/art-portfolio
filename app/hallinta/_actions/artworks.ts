"use server";

// The CMS's artwork actions. Each checks the session (cmsAction) and answers with a plain result the screens
// turn into words; nothing here throws at her for an expected outcome such as another window having saved first.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { artworkInput } from "@/lib/artworks/input";
import { discardPending, markGiven, publishArtwork, saveArtworkEdits, unpublishArtwork } from "@/lib/artworks/pending";
import { binArtwork, binPhoto, createArtwork, makeMainPhoto, NeedsSizeError, orderPhotos, reorderArtworks } from "@/lib/artworks/repo";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import type { Corners } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import { t } from "@/lib/labels";
import { cleanAdjust } from "@/lib/photos/adjust";
import { PhotoError } from "@/lib/photos/errors";
import { recropPhoto } from "@/lib/photos/pipeline";

export type ActionResult =
  | { ok: true; revision?: number }
  | { ok: false; problem: "conflict" | "needsSize" | "invalid" | "photo"; fields?: string[]; message?: string };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const done = (revision?: number): ActionResult => ({ ok: true, revision });

/** Expected refusals become results; anything else is a real failure and is thrown. */
function refusal(error: unknown): ActionResult {
  if (error instanceof ConflictError) return { ok: false, problem: "conflict" };
  if (error instanceof NeedsSizeError) return { ok: false, problem: "needsSize", fields: ["widthCm", "heightCm"] };
  if (error instanceof PhotoError) return { ok: false, problem: "photo", message: t.photo.errors[error.code] };
  throw error;
}

function refresh(id?: string) {
  revalidatePath("/hallinta", "layout");
  if (id) revalidatePath(`/hallinta/teokset/${id}`);
}

/** New drafts, one per picked photo, named "Nimetön" until she names them. Returns their ids, in order. */
export const createDraftsAction = cmsAction(async (_session, count: number): Promise<string[]> => {
  const ids: string[] = [];
  for (let i = 0; i < Math.min(Math.max(1, Math.floor(count)), 50); i++) {
    ids.push(await createArtwork(db(), artworkInput.parse({ title: t.cms.untitled, media: ["akryyli"] })));
  }
  refresh();
  return ids;
});

/**
 * Autosave. `revision` is what the editor started from; `force` keeps this window's version over another's (she
 * chose so, in plain words, after a conflict).
 */
export const saveArtworkEditsAction = cmsAction(
  async (_session, id: string, revision: number, values: unknown, force = false): Promise<ActionResult> => {
    const parsed = artworkInput.safeParse(values);
    if (!parsed.success) {
      return { ok: false, problem: "invalid", fields: [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))] };
    }
    try {
      let base = revision;
      if (force) base = (await db().selectFrom("artworks").select("revision").where("id", "=", id).executeTakeFirstOrThrow()).revision;
      const next = await saveArtworkEdits(db(), id, base, parsed.data);
      refresh(id);
      return done(next);
    } catch (error) {
      return refusal(error);
    }
  }
);

export const publishArtworkAction = cmsAction(async (_session, id: string, revision: number): Promise<ActionResult> => {
  try {
    const next = await publishArtwork(db(), id, revision);
    refresh(id);
    return done(next);
  } catch (error) {
    return refusal(error);
  }
});

export const unpublishArtworkAction = cmsAction(async (_session, id: string, status: "hidden" | "draft"): Promise<ActionResult> => {
  if (status !== "hidden" && status !== "draft") return { ok: false, problem: "invalid" };
  await unpublishArtwork(db(), id, status);
  refresh(id);
  return done();
});

export const discardPendingAction = cmsAction(async (_session, id: string, revision: number): Promise<ActionResult> => {
  try {
    const next = await discardPending(db(), id, revision);
    refresh(id);
    return done(next);
  } catch (error) {
    return refusal(error);
  }
});

/** Publish or hide from the list, where no editor revision is at hand: the newest one is used. */
export const setStatusFromListAction = cmsAction(async (_session, id: string, status: "published" | "hidden"): Promise<ActionResult> => {
  try {
    if (status === "hidden") await unpublishArtwork(db(), id, "hidden");
    else {
      const { revision } = await db().selectFrom("artworks").select("revision").where("id", "=", id).executeTakeFirstOrThrow();
      await publishArtwork(db(), id, revision);
    }
    refresh(id);
    return done();
  } catch (error) {
    return refusal(error);
  }
});

export const reorderArtworksAction = cmsAction(async (_session, ids: string[]): Promise<ActionResult> => {
  try {
    await reorderArtworks(db(), ids);
    refresh();
    return done();
  } catch (error) {
    return refusal(error);
  }
});

export const binArtworkNowAction = cmsAction(async (_session, id: string, inBin: boolean): Promise<ActionResult> => {
  await binArtwork(db(), id, inBin);
  refresh(id);
  return done();
});

/** The bin's restore buttons are plain forms. */
export const binArtworkAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binArtwork(db(), field(form, "id"), inBin);
  refresh();
  redirect(inBin ? "/hallinta/teokset?viesti=roskakoriin" : "/hallinta/roskakori?viesti=palautettu");
});

export const binPhotoAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binPhoto(db(), field(form, "photoId"), inBin);
  refresh(field(form, "artworkId"));
  redirect(inBin ? `/hallinta/teokset/${field(form, "artworkId")}?viesti=roskakoriin` : "/hallinta/roskakori?viesti=palautettu");
});

export const removePhotoAction = cmsAction(async (_session, artworkId: string, photoId: string): Promise<ActionResult> => {
  await binPhoto(db(), photoId, true);
  refresh(artworkId);
  return done();
});

export const makeMainPhotoAction = cmsAction(async (_session, artworkId: string, photoId: string): Promise<ActionResult> => {
  await makeMainPhoto(db(), photoId);
  refresh(artworkId);
  return done();
});

export const orderPhotosAction = cmsAction(async (_session, artworkId: string, photoIds: string[]): Promise<ActionResult> => {
  await orderPhotos(db(), artworkId, photoIds);
  refresh(artworkId);
  return done();
});

function cleanCorners(value: unknown): Corners | null | "invalid" {
  if (value === null) return null;
  if (!Array.isArray(value) || value.length !== 4) return "invalid";
  const points = value.map((p) => ({ x: Number((p as { x: unknown }).x), y: Number((p as { y: unknown }).y) }));
  return points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ? (points as Corners) : "invalid";
}

/** Straightens a photo again from its original: new corners, the real size, her light fix. */
export const recropPhotoAction = cmsAction(
  async (
    _session,
    artworkId: string,
    photoId: string,
    corners: unknown,
    sizeCm: { width: number; height: number } | null,
    adjust: unknown
  ): Promise<ActionResult> => {
    const clean = cleanCorners(corners);
    if (clean === "invalid") return { ok: false, problem: "photo", message: t.photo.errors.kulmat };
    const size = sizeCm && sizeCm.width > 0 && sizeCm.height > 0 ? { width: Number(sizeCm.width), height: Number(sizeCm.height) } : null;
    try {
      await recropPhoto(db(), photoId, clean, { sizeCm: size, adjust: cleanAdjust(adjust) });
      refresh(artworkId);
      return done();
    } catch (error) {
      return refusal(error);
    }
  }
);

/** From the hearts page: given to this person. Their name stays in the CMS. */
export const markGivenAction = cmsAction(async (_session, artworkId: string, name: string): Promise<ActionResult> => {
  await markGiven(db(), artworkId, name);
  refresh(artworkId);
  return done();
});
