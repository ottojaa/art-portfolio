"use server";

import { redirect } from "next/navigation";
import { artworkFormValues, artworkInput } from "@/lib/artworks/input";
import {
  binArtwork,
  binPhoto,
  createArtwork,
  makeMainPhoto,
  moveArtwork,
  NeedsSizeError,
  setArtworkStatus,
  updateArtwork
} from "@/lib/artworks/repo";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import type { ArtworkStatus } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import { PhotoError } from "@/lib/photos/errors";
import { parseCorners, recropPhoto } from "@/lib/photos/pipeline";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");
const artworkPage = (id: string, query = "") => `/hallinta/teokset/${id}${query}`;

function problemOf(error: unknown): string {
  if (error instanceof ConflictError) return "ristiriita";
  if (error instanceof NeedsSizeError) return "mitat";
  throw error;
}

export const createArtworkAction = cmsAction(async (_session, form: FormData) => {
  const parsed = artworkInput.safeParse({ title: field(form, "title") || t.cms.untitled });
  if (!parsed.success) redirect("/hallinta/teokset?virhe=kentat");
  const id = await createArtwork(db(), parsed.data);
  redirect(artworkPage(id));
});

export const saveArtworkAction = cmsAction(async (_session, form: FormData) => {
  const id = field(form, "id");
  const parsed = artworkInput.safeParse(artworkFormValues(form));
  if (!parsed.success) redirect(artworkPage(id, "?virhe=kentat"));
  let problem: string | undefined;
  try {
    await updateArtwork(db(), id, Number(field(form, "revision")), parsed.data);
  } catch (error) {
    problem = problemOf(error);
  }
  redirect(artworkPage(id, problem ? `?virhe=${problem}` : "?viesti=tallennettu"));
});

export const setArtworkStatusAction = cmsAction(async (_session, form: FormData) => {
  const id = field(form, "id");
  const status = field(form, "status") as ArtworkStatus;
  if (!["draft", "published", "hidden"].includes(status)) redirect(artworkPage(id, "?virhe=kentat"));
  let problem: string | undefined;
  try {
    await setArtworkStatus(db(), id, status);
  } catch (error) {
    problem = problemOf(error);
  }
  redirect(artworkPage(id, problem ? `?virhe=${problem}` : "?viesti=tallennettu"));
});

export const binArtworkAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binArtwork(db(), field(form, "id"), inBin);
  redirect(inBin ? "/hallinta/teokset?viesti=roskakoriin" : "/hallinta/roskakori?viesti=palautettu");
});

export const moveArtworkAction = cmsAction(async (_session, form: FormData) => {
  await moveArtwork(db(), field(form, "id"), field(form, "direction") === "up" ? -1 : 1);
  redirect("/hallinta/teokset");
});

export const makeMainPhotoAction = cmsAction(async (_session, form: FormData) => {
  await makeMainPhoto(db(), field(form, "photoId"));
  redirect(artworkPage(field(form, "artworkId"), "?viesti=tallennettu"));
});

export const binPhotoAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binPhoto(db(), field(form, "photoId"), inBin);
  redirect(inBin ? artworkPage(field(form, "artworkId"), "?viesti=roskakoriin") : "/hallinta/roskakori?viesti=palautettu");
});

export const recropPhotoAction = cmsAction(async (_session, form: FormData) => {
  const artworkId = field(form, "artworkId");
  const corners = parseCorners(["tl", "tr", "br", "bl"].map((corner) => field(form, corner)));
  if (corners === "invalid") redirect(artworkPage(artworkId, "?virhe=kulmat"));
  let query: string;
  try {
    const { warnings } = await recropPhoto(db(), field(form, "photoId"), corners);
    query = `?viesti=kuva${warnings.map((w) => `&varoitus=${w}`).join("")}`;
  } catch (error) {
    if (!(error instanceof PhotoError)) throw error;
    query = `?virhe=${error.code}`;
  }
  redirect(artworkPage(artworkId, query));
});
