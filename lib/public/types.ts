import type { LuminanceMap, RenditionFile } from "@/lib/db/schema";
import type { RoomSettings, SiteSettings } from "@/lib/documents/content";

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

/** How a work is framed, as she entered it. The site draws the frame from these. */
export interface FrameFields {
  frame: string | null;
  frameWidthCm: number | null;
  glazing: string;
  mat: boolean;
  matWidthCm: number | null;
}

export interface PublicArtworkCard extends FrameFields {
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
  hangsBothWays: boolean;
  colourNote: string;
  description: string;
  /** Her colour for this work's page in each version; null is automatic. */
  wallColour: string | null;
  valoTint: string | null;
  bandColour: string | null;
  /** Her own room for this work, or null for the site's. */
  room: RoomSettings | null;
  pictures: PublicPicture[];
}

/** Everything a block may draw from: the published works and the settings. Loaded once per request. */
export interface SiteData {
  settings: SiteSettings;
  /** Published works in her order. */
  works: PublicArtworkCard[];
  /** The same works, most recently published first. */
  newest: PublicArtworkCard[];
}
