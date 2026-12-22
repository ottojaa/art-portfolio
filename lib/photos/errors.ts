/** Why a photo was refused. Each code has a Finnish message in labels (`photo.errors`). */
export type PhotoErrorCode = "tyyppi" | "koko" | "rikki" | "tyhja" | "kulmat" | "pikselit" | "teos" | "tuntematon";

export class PhotoError extends Error {
  constructor(
    readonly code: PhotoErrorCode,
    cause?: unknown
  ) {
    super(`photo refused: ${code}`, { cause });
  }
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
/** About 100 megapixels: more than any phone takes, small enough to decode safely. */
export const MAX_INPUT_PIXELS = 100_000_000;
