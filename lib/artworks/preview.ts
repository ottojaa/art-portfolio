// A work's page as its Julkaise would make it, drawn by the CMS from the editor's form: the same shape the public
// page draws from, built from what the CMS knows. Pure, so the editor can redraw it as she types.
import { roomSettings } from "@/lib/documents/content";
import { effectiveColours } from "@/lib/photos/families";
import type { PublicArtwork, PublicPicture } from "@/lib/public/types";
import type { CmsArtwork, CmsPhoto } from "./cms-view";
import type { ArtworkInput } from "./input";

const picture = (photo: CmsPhoto): PublicPicture | null =>
  photo.picture
    ? {
        ...photo.picture,
        averageColour: photo.averageColour,
        palette: photo.palette,
        luminance: photo.luminance ?? { n: 0, lo: [], mid: [], hi: [] }
      }
    : null;

export function previewArtwork(artwork: Pick<CmsArtwork, "id" | "slug" | "photos" | "coloursFound">, input: ArtworkInput): PublicArtwork {
  const photos = [...artwork.photos].sort((a, b) => Number(b.isMain) - Number(a.isMain));
  const pictures = photos.map(picture).filter((p): p is PublicPicture => p !== null);
  return {
    id: artwork.id,
    slug: artwork.slug,
    title: input.title,
    year: input.year,
    widthCm: input.widthCm,
    heightCm: input.heightCm,
    given: input.given,
    colours: effectiveColours(artwork.coloursFound, input.coloursAdded, input.coloursRemoved),
    picture: pictures[0] ?? null,
    pictures,
    support: input.support,
    supportOther: input.support === "muu" ? input.supportOther : null,
    media: input.media,
    frame: input.frame,
    frameWidthCm: input.frame ? input.frameWidthCm : null,
    glazing: input.glazing,
    mat: input.mat,
    matWidthCm: input.mat ? input.matWidthCm : null,
    hangsBothWays: input.hangsBothWays,
    colourNote: input.colourNote,
    description: input.description,
    wallColour: input.wallColour,
    valoTint: input.valoTint,
    bandColour: input.bandColour,
    room: input.room ? roomSettings.parse(input.room) : null
  };
}
