import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { decodePhoto } from "./decode";
import { sniffPhotoType } from "./sniff";
import { readOriginal, storageRoot } from "./storage";

/** The long edge of the copy the crop step shows. Corners placed on it are scaled to the original's pixels. */
export const PREVIEW_EDGE = 2048;

const previewPath = (photoId: string) => path.join(/* turbopackIgnore: true */ storageRoot(), "previews", `${photoId}-${PREVIEW_EDGE}.jpg`);

/**
 * A JPEG of the original as it is seen (turned by EXIF, HEIC decoded), at most PREVIEW_EDGE pixels on its long
 * edge, for the crop step in the CMS only. Made once and kept beside the web pictures; the original is only read.
 */
export async function originalPreview(db: Db, photoId: string): Promise<Buffer | null> {
  if (!z.uuid().safeParse(photoId).success) return null;
  const cached = await fs.readFile(previewPath(photoId)).catch(() => null);
  if (cached) return cached;
  const photo = await db.selectFrom("artwork_photos").select(["original_path"]).where("id", "=", photoId).executeTakeFirst();
  if (!photo) return null;
  const bytes = await readOriginal(photo.original_path);
  const type = sniffPhotoType(bytes);
  if (!type) return null;
  const pixels = await decodePhoto(bytes, type);
  const jpeg = await sharp(pixels.data, { raw: { width: pixels.width, height: pixels.height, channels: 3 } })
    .resize({ width: PREVIEW_EDGE, height: PREVIEW_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 86 })
    .toBuffer();
  await fs.mkdir(path.dirname(previewPath(photoId)), { recursive: true });
  // Written under a temporary name and renamed, so a half-written copy is never served.
  const temporary = `${previewPath(photoId)}.${process.pid}.tmp`;
  await fs.writeFile(temporary, jpeg);
  await fs.rename(temporary, previewPath(photoId));
  return jpeg;
}
