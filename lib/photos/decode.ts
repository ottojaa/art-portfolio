import sharp, { type Sharp } from "sharp";
import { MAX_INPUT_PIXELS, PhotoError } from "./errors";
import { decodeHeicPixels, heicIccProfile, withIccChunk } from "./heic";
import type { PhotoType } from "./sniff";

/** Pixels as plain sRGB, 3 bytes each, row by row, turned the way the photo is meant to be seen. */
export interface RgbImage {
  data: Buffer;
  width: number;
  height: number;
}

async function toRgb(input: Sharp): Promise<RgbImage> {
  // rotate() with no angle applies the EXIF orientation. Embedded colour profiles are converted to sRGB.
  const { data, info } = await input.rotate().toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

export async function decodePhoto(bytes: Buffer, type: PhotoType): Promise<RgbImage> {
  const options = { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" as const };
  try {
    if (type !== "heic") return await toRgb(sharp(bytes, options));
    const pixels = await decodeHeicPixels(bytes);
    if (pixels.width * pixels.height > MAX_INPUT_PIXELS) throw new PhotoError("pikselit");
    const icc = heicIccProfile(bytes);
    let png: Buffer = await sharp(pixels.data, { raw: { width: pixels.width, height: pixels.height, channels: 4 }, limitInputPixels: MAX_INPUT_PIXELS })
      .png({ compressionLevel: 0 })
      .toBuffer();
    if (icc) png = withIccChunk(png, icc);
    return await toRgb(sharp(png, options));
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    if (error instanceof Error && /pixel limit/i.test(error.message)) throw new PhotoError("pikselit", error);
    throw new PhotoError("rikki", error);
  }
}
