// The room's wall colours: the page's own wall, her six walls, ordinary home colours, or any colour. The colours are
// the site settings' own (lib/documents/content.ts).
import { HOME_WALLS, WALLS, type ColourVersion } from "@/lib/documents/content";
import { mix, type Surface } from "@/lib/site/colour";

export { tone } from "@/lib/site/colour";

const HEX = /^#[0-9a-f]{6}$/i;
const NAMED: Record<string, string> = { ...WALLS, ...HOME_WALLS };

export const isCustomWall = (value: string): boolean => HEX.test(value);

/** The colour a room wall setting paints: `sivu` is the page's own wall. */
export function wallHex(value: string, pageWall: string): string {
  if (value === "sivu") return pageWall;
  return NAMED[value] ?? (HEX.test(value) ? value.toLowerCase() : pageWall);
}

/**
 * "Sivun väri": the colour the artwork's page has in the colour version in use. Huoneet paints the work's wall; Valo
 * lights a pale ground with the work's tint (or its own colour); Graafinen keeps its calm paper.
 */
export function pageWallFor(version: ColourVersion, surface: Surface, accent: string): string {
  if (version === "huoneet") return surface.wall;
  if (version === "valo") return mix(surface.tint ?? accent, "#f5f2ec", 0.83);
  return "#f3f1ec";
}
