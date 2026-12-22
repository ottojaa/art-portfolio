// Colour arithmetic shared by the public site and the CMS: brightness, tone, mixing and the "automatic" walls.
// Pure functions of hex colours, so they run on the server and in the browser alike.
import { BANDS, BAND_KEYS, WALLS, type SurfaceWalls } from "@/lib/documents/content";
import type { ColourFamily } from "@/lib/photos/families";

export const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Gamma-encoded luma, 0–1. */
export const luma = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const isDark = (hex: string) => luma(hex) < 0.42;
export const tone = (hex: string): "dark" | "light" => (isDark(hex) ? "dark" : "light");

/** Hue in degrees, or null for a grey. */
export function hue(hex: string): number | null {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (d < 0.05) return null;
  const x = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (x * 60 + 360) % 360;
}

/** `a` moved towards `b` by `t` (0–1), in sRGB. */
export const mix = (a: string, b: string, t: number) => {
  const B = rgb(b);
  return "#" + rgb(a).map((x, i) => Math.round((x * (1 - t) + B[i]! * t) * 255).toString(16).padStart(2, "0")).join("");
};

/** What the site needs to know of a painting's colours: its average and its most characteristic colour. */
export interface PaintingColours {
  averageColour: string;
  palette: string[];
}
export const accentOf = (p: PaintingColours) => p.palette[0] ?? p.averageColour;

/**
 * Huoneet's automatic wall for a work: a dark painting gets a light wall; any other the deep wall whose hue is
 * furthest from the painting's own colour, so the wall frames the painting instead of matching it.
 */
export function wallFor(p: PaintingColours): string {
  if (luma(p.averageColour) < 0.3) return WALLS.savi;
  const h = hue(accentOf(p));
  const deep = Object.values(WALLS).filter(isDark);
  if (h == null) return WALLS.meri;
  let best: string = deep[0]!, bestDistance = -1;
  for (const wall of deep) {
    const wh = hue(wall) ?? 0;
    const distance = Math.min(Math.abs(wh - h), 360 - Math.abs(wh - h));
    if (distance > bestDistance) {
      bestDistance = distance;
      best = wall;
    }
  }
  return best;
}

/** A wall key or hex as a hex; `auto` (or nothing) as `fallback`. */
export const wallHex = (value: string | null | undefined, fallback: string): string =>
  !value || value === "auto" ? fallback : (WALLS as Record<string, string>)[value] ?? (/^#[0-9a-f]{6}$/i.test(value) ? value : fallback);

/** The colours a block or page shows, one per colour version. `tint` null: Valo follows the work in view. */
export interface Surface {
  wall: string;
  tint: string | null;
  band: string;
}

/**
 * A block's colours. `index` is its place among the page's banded blocks: Graafinen's automatic bands take the five
 * colours in turn down the page.
 */
export function blockSurface(walls: SurfaceWalls, index: number, defaultWall: string = WALLS.kalkki): Surface {
  return {
    wall: wallHex(walls.huoneet, defaultWall),
    tint: walls.valo === "auto" ? null : WALLS[walls.valo],
    band: walls.graafinen === "auto" ? BANDS[BAND_KEYS[index % BAND_KEYS.length]!] : BANDS[walls.graafinen]
  };
}

/** An artwork's colours: her choice per version (hex, null = automatic), else the painting's own. */
export function artworkSurface(
  choice: { wallColour: string | null; valoTint: string | null; bandColour: string | null },
  picture: PaintingColours | null
): Surface {
  const fallback = picture ?? { averageColour: "#8a8a8a", palette: [] };
  return {
    wall: choice.wallColour ?? wallFor(fallback),
    tint: choice.valoTint,
    band: choice.bandColour ?? accentOf(fallback)
  };
}

/** The CSS custom properties and data attributes a surface puts on its element. */
export function surfaceAttributes(surface: Surface) {
  return {
    style: { "--wall": surface.wall, "--band": surface.band } as React.CSSProperties,
    "data-tone": tone(surface.wall),
    "data-band-tone": tone(surface.band),
    ...(surface.tint ? { "data-amb-fixed": surface.tint } : {})
  };
}

/** The swatch each colour family has in the filter. */
export const FAMILY_SWATCHES: Record<ColourFamily, string> = {
  punainen: "#c0392b",
  oranssi: "#e07b28",
  keltainen: "#e3c13b",
  vihreä: "#4f8a3c",
  sininen: "#2f6db3",
  violetti: "#7b4fa0",
  vaaleanpunainen: "#e8a3b8",
  ruskea: "#7a5233",
  musta: "#1c1b1a",
  valkoinen: "#f6f4ef"
};
