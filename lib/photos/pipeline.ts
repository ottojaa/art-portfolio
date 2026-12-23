import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { Db } from "@/lib/db";
import { effectiveInput, placePhotoPicture } from "@/lib/artworks/pending";
import type { Corners, LightAdjust, RenditionFile } from "@/lib/db/schema";
import { applyAdjust, cleanAdjust } from "./adjust";
import { averageColour, blurredPreview, colourFamilies, fitWithin, luminanceMap, palette } from "./analyse";
import { decodePhoto, type RgbImage } from "./decode";
import { MAX_UPLOAD_BYTES, PhotoError } from "./errors";
import { estimateAspect } from "./aspect";
import { cornersProblem, straighten, straightenedSize, wholePhoto } from "./perspective";
import { extensionOf, mimeOf, sniffPhotoType, type PhotoType } from "./sniff";
import {
  makeTempDir,
  readOriginal,
  removeUnreferencedOriginal,
  renditionDir,
  sha256,
  writeOriginal
} from "./storage";

/** Web picture widths. The largest is enough to look into the brushwork of a two-metre canvas. */
export const WIDTHS = [480, 960, 1600, 2400, 3600];
const SHAPE_WARNING_RATIO = 1.2;

export type PhotoWarning = "muoto" | "eiKokoa";

interface SizeCm {
  width: number;
  height: number;
}

interface Rendered {
  id: string;
  dir: string;
  width: number;
  height: number;
  files: RenditionFile[];
  lqip: string;
  averageColour: string;
  palette: string[];
  colours: string[];
  colourShares: Record<string, number>;
  luminance: ReturnType<typeof luminanceMap>;
  warnings: PhotoWarning[];
}

function widthsFor(width: number): number[] {
  const widths = WIDTHS.filter((w) => w <= width);
  const largest = widths.at(-1) ?? 0;
  if (width < WIDTHS.at(-1)! && width > largest * 1.2) widths.push(width);
  return widths;
}

/** Straightens the photo, makes the web pictures in a temporary folder and measures the painting. */
async function render(photo: RgbImage, corners: Corners | null, sizeCm: SizeCm | null, adjust: LightAdjust | null): Promise<Rendered> {
  const quad = corners ?? wholePhoto(photo.width, photo.height);
  const warnings: PhotoWarning[] = [];
  if (!sizeCm) warnings.push("eiKokoa");
  const aspect = sizeCm ? sizeCm.width / sizeCm.height : estimateAspect(quad, photo.width, photo.height);
  if (sizeCm && corners) {
    const ratio = estimateAspect(quad, photo.width, photo.height) / aspect;
    if (ratio > SHAPE_WARNING_RATIO || ratio < 1 / SHAPE_WARNING_RATIO) warnings.push("muoto");
  }
  const size = straightenedSize(quad, aspect);
  const untouched = !corners && size.width === photo.width && size.height === photo.height;
  // The light fix changes pixels in place, so it never gets the decoded photo itself.
  const painting = untouched ? (adjust ? { ...photo, data: Buffer.from(photo.data) } : photo) : straighten(photo, quad, size);
  applyAdjust(painting.data, 3, adjust);

  const id = randomUUID();
  const dir = await makeTempDir();
  try {
    const input = () => sharp(painting.data, { raw: { width: painting.width, height: painting.height, channels: 3 } });
    const files: RenditionFile[] = [];
    for (const width of widthsFor(painting.width)) {
      for (const format of ["avif", "webp"] as const) {
        const resized = input().resize({ width, withoutEnlargement: true });
        // No metadata is written: sharp drops EXIF (and with it any location) unless asked to keep it.
        const encoded =
          format === "avif" ? resized.avif({ quality: 60, effort: 3 }) : resized.webp({ quality: 82, effort: 4 });
        const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
        const file = `${width}.${format}`;
        await fs.writeFile(path.join(/* turbopackIgnore: true */ dir, file), data);
        files.push({ width: info.width, height: info.height, format, file, bytes: data.length });
      }
    }
    const thumb = await fitWithin(painting, 160);
    const families = colourFamilies(thumb);
    return {
      id,
      dir,
      width: painting.width,
      height: painting.height,
      files,
      lqip: await blurredPreview(painting),
      averageColour: averageColour(thumb),
      palette: palette(thumb),
      colours: families.colours,
      colourShares: families.shares,
      luminance: luminanceMap(await fitWithin(painting, 2400)),
      warnings
    };
  } catch (error) {
    await fs.rm(dir, { recursive: true, force: true });
    throw error;
  }
}

async function placeRendition(rendered: Rendered) {
  await fs.mkdir(path.dirname(renditionDir(rendered.id)), { recursive: true });
  await fs.rename(rendered.dir, renditionDir(rendered.id));
}

function renditionRow(rendered: Rendered, photoId: string, corners: Corners | null, sizeCm: SizeCm | null, adjust: LightAdjust | null) {
  return {
    adjust: adjust ? JSON.stringify(adjust) : null,
    id: rendered.id,
    photo_id: photoId,
    corners: corners ? JSON.stringify(corners) : null,
    size_cm: sizeCm ? JSON.stringify(sizeCm) : null,
    width: rendered.width,
    height: rendered.height,
    files: JSON.stringify(rendered.files),
    lqip: rendered.lqip,
    average_colour: rendered.averageColour,
    palette: rendered.palette,
    colours: rendered.colours,
    colour_shares: JSON.stringify(rendered.colourShares),
    luminance: JSON.stringify(rendered.luminance)
  };
}

/** The size the editor shows: what waits for Julkaise on a published work, else the columns. */
async function artworkSize(db: Db, artworkId: string): Promise<SizeCm | null> {
  const artwork = await db.selectFrom("artworks").selectAll().where("id", "=", artworkId).where("deleted_at", "is", null).executeTakeFirst();
  if (!artwork) throw new PhotoError("teos");
  const { widthCm, heightCm } = effectiveInput(artwork);
  return widthCm && heightCm ? { width: widthCm, height: heightCm } : null;
}

export interface AddPhotoInput {
  artworkId: string;
  bytes: Buffer;
  filename: string;
  corners: Corners | null;
  /** The uploader's key for this upload: sending it again returns the photo already stored. */
  clientKey?: string | null;
}

export interface AddPhotoResult {
  photoId: string;
  renditionId: string;
  warnings: PhotoWarning[];
}

function checkUpload(bytes: Buffer): PhotoType {
  if (bytes.length === 0) throw new PhotoError("tyhja");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new PhotoError("koko");
  const type = sniffPhotoType(bytes);
  if (!type) throw new PhotoError("tyyppi");
  return type;
}

async function photoByClientKey(db: Db, artworkId: string, clientKey: string | null | undefined) {
  if (!clientKey) return undefined;
  return db
    .selectFrom("artwork_photos")
    .innerJoin("photo_renditions", "photo_renditions.photo_id", "artwork_photos.id")
    .select(["artwork_photos.id", "photo_renditions.id as rendition_id"])
    .where("artwork_photos.artwork_id", "=", artworkId)
    .where("artwork_photos.client_key", "=", clientKey)
    .orderBy("photo_renditions.created_at")
    .executeTakeFirst();
}

/**
 * Adds a photo to an artwork: keeps the original byte for byte, makes the web pictures from the straightened
 * painting, and records both. On any failure nothing is left behind: no row, no file. On a published work the new
 * photo waits for Julkaise. An upload sent again with the same client key returns the photo stored the first time.
 */
export async function addPhoto(db: Db, input: AddPhotoInput): Promise<AddPhotoResult> {
  const type = checkUpload(input.bytes);
  const clientKey = input.clientKey?.slice(0, 100) || null;
  const already = await photoByClientKey(db, input.artworkId, clientKey);
  if (already) return { photoId: already.id, renditionId: already.rendition_id, warnings: [] };
  const sizeCm = await artworkSize(db, input.artworkId);
  const photo = await decodePhoto(input.bytes, type);
  if (input.corners && cornersProblem(input.corners, photo.width, photo.height)) throw new PhotoError("kulmat");

  const rendered = await render(photo, input.corners, sizeCm, null);
  const photoId = randomUUID();
  let original: string | undefined;
  let placed = false;
  try {
    original = await writeOriginal(photoId, extensionOf[type], input.bytes);
    await placeRendition(rendered);
    placed = true;
    await db.transaction().execute(async (trx) => {
      const last = await trx
        .selectFrom("artwork_photos")
        .select((eb) => eb.fn.max("sort_order").as("max"))
        .where("artwork_id", "=", input.artworkId)
        .executeTakeFirst();
      await trx
        .insertInto("artwork_photos")
        .values({
          id: photoId,
          artwork_id: input.artworkId,
          is_main: false,
          sort_order: Number(last?.max ?? 0) + 1,
          original_path: original!,
          original_sha256: sha256(input.bytes),
          original_mime: mimeOf[type],
          original_bytes: input.bytes.length,
          original_filename: input.filename.slice(0, 255),
          width: photo.width,
          height: photo.height,
          client_key: clientKey
        })
        .execute();
      await trx.insertInto("photo_renditions").values(renditionRow(rendered, photoId, input.corners, sizeCm, null)).execute();
      await placePhotoPicture(trx, input.artworkId, photoId, rendered.id, true);
    });
  } catch (error) {
    await fs.rm(placed ? renditionDir(rendered.id) : rendered.dir, { recursive: true, force: true });
    if (original) await removeUnreferencedOriginal(original);
    // The same upload finished in another request meanwhile: answer with that one.
    const twin = await photoByClientKey(db, input.artworkId, clientKey).catch(() => undefined);
    if (twin) return { photoId: twin.id, renditionId: twin.rendition_id, warnings: [] };
    throw error instanceof PhotoError ? error : new PhotoError("tuntematon", error);
  }
  return { photoId, renditionId: rendered.id, warnings: rendered.warnings };
}

export interface RecropOptions {
  /** The real size to straighten to; by default the artwork's own. */
  sizeCm?: SizeCm | null;
  adjust?: LightAdjust | null;
}

/**
 * Crops a photo again from its original, with new corners (or none), in the real size's shape. On a published
 * work the new picture waits for Julkaise.
 */
export async function recropPhoto(db: Db, photoId: string, corners: Corners | null, options: RecropOptions = {}): Promise<AddPhotoResult> {
  const row = await db
    .selectFrom("artwork_photos")
    .select(["artwork_id", "original_path", "original_sha256", "original_mime"])
    .where("id", "=", photoId)
    .executeTakeFirst();
  if (!row) throw new PhotoError("teos");
  const bytes = await readOriginal(row.original_path);
  if (sha256(bytes) !== row.original_sha256) throw new Error(`Original of photo ${photoId} does not match its checksum.`);
  const type = sniffPhotoType(bytes)!;
  const sizeCm = options.sizeCm !== undefined ? options.sizeCm : await artworkSize(db, row.artwork_id);
  const adjust = cleanAdjust(options.adjust);
  const photo = await decodePhoto(bytes, type);
  if (corners && cornersProblem(corners, photo.width, photo.height)) throw new PhotoError("kulmat");

  const rendered = await render(photo, corners, sizeCm, adjust);
  let placed = false;
  try {
    await placeRendition(rendered);
    placed = true;
    await db.transaction().execute(async (trx) => {
      await trx.insertInto("photo_renditions").values(renditionRow(rendered, photoId, corners, sizeCm, adjust)).execute();
      await placePhotoPicture(trx, row.artwork_id, photoId, rendered.id, false);
    });
  } catch (error) {
    await fs.rm(placed ? renditionDir(rendered.id) : rendered.dir, { recursive: true, force: true });
    throw error instanceof PhotoError ? error : new PhotoError("tuntematon", error);
  }
  return { photoId, renditionId: rendered.id, warnings: rendered.warnings };
}

/** Parses corners typed as four "x,y" pairs; empty input means none. */
export function parseCorners(values: (string | null | undefined)[]): Corners | null | "invalid" {
  if (values.every((v) => !v?.trim())) return null;
  const points = values.map((value) => {
    const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(value ?? "");
    return match ? { x: Number(match[1]!.replace(",", ".")), y: Number(match[2]!.replace(",", ".")) } : null;
  });
  if (points.length !== 4 || points.some((p) => !p)) return "invalid";
  return points as Corners;
}
