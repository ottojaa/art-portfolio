import type { RenditionFile } from "@/lib/db/schema";

/** The address of one web picture. It contains the rendition's id, so it changes whenever the picture does. */
export const pictureUrl = (renditionId: string, file: string) => `/kuvat/${renditionId}/${file}`;

export function srcSet(renditionId: string, files: RenditionFile[], format: RenditionFile["format"]) {
  return files
    .filter((f) => f.format === format)
    .map((f) => `${pictureUrl(renditionId, f.file)} ${f.width}w`)
    .join(", ");
}
