import type { LuminanceMap, RenditionFile } from "@/lib/db/schema";

// What the public side may know. Built from explicit column lists in lib/public/queries.ts: no names of people
// who hearted or were given a work, nothing of drafts or hidden works.

export interface PublicPicture {
  renditionId: string;
  width: number;
  height: number;
  files: RenditionFile[];
  lqip: string;
  averageColour: string;
  palette: string[];
  luminance: LuminanceMap;
}

export interface PublicArtworkCard {
  id: string;
  slug: string;
  title: string;
  year: number | null;
  widthCm: number | null;
  heightCm: number | null;
  given: boolean;
  colours: string[];
  picture: PublicPicture | null;
}

export interface PublicArtwork extends PublicArtworkCard {
  support: string;
  supportOther: string | null;
  media: string[];
  frame: string | null;
  frameWidthCm: number | null;
  glazing: string;
  mat: boolean;
  matWidthCm: number | null;
  hangsBothWays: boolean;
  colourNote: string;
  description: string;
  wallColour: string | null;
  room: Record<string, unknown> | null;
  pictures: PublicPicture[];
}
