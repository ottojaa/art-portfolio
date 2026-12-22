// What the CMS's editors and the page in their frame say to each other, with postMessage, within this site only.
import type { ColourVersion, PageContent, SiteSettings } from "@/lib/documents/content";
import type { NavPage } from "@/components/public/site-header";
import type { ColourFamily } from "@/lib/photos/families";
import type { PublicArtwork } from "@/lib/public/types";

/** Which page the frame draws, and from what. */
export type FrameView =
  | { kind: "home"; content: PageContent }
  | { kind: "page"; slug: string; content: PageContent }
  | { kind: "works"; picked: ColourFamily[] }
  | { kind: "artwork"; work: PublicArtwork };

/** From the editor: the unsaved state to draw. Every field is optional; what is left out stays as it is. */
export interface EditorMessage {
  to: "frame";
  settings?: SiteSettings;
  menu?: NavPage[];
  content?: PageContent;
  work?: PublicArtwork;
  /** Draw in this colour version instead of the settings' own (the artwork editor shows each in turn). */
  version?: ColourVersion | null;
  /** The section she has selected, outlined on the page. */
  selected?: string | null;
}

/** From the frame. */
export type FrameMessage =
  | { to: "editor"; type: "ready" }
  | { to: "editor"; type: "select"; id: string }
  | { to: "editor"; type: "navigated"; path: string };

/** Public addresses as the frame's own (`/teokset` → `/hallinta/kehys/teokset`). */
export const FRAME_ROOT = "/hallinta/kehys";
export const framePath = (publicPath: string) => `${FRAME_ROOT}${publicPath === "/" ? "" : publicPath}`;
