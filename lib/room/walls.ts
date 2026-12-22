// The room's wall colours: the page's own wall, her six walls, ordinary home colours, or any colour.

export const HER_WALLS = {
  kalkki: "#ece6dc",
  savi: "#d8c9b1",
  salvia: "#b7bfae",
  meri: "#2f4a4f",
  yo: "#1f2838",
  terra: "#8d4a3b"
} as const;

export const HOME_WALLS = {
  valkoinen: "#f2f0eb",
  murrettu: "#e8e2d6",
  vaaleanharmaa: "#d5d3ce",
  greige: "#cbc2b3",
  tummanharmaa: "#4b4c4e"
} as const;

export type HerWall = keyof typeof HER_WALLS;
export type HomeWall = keyof typeof HOME_WALLS;
/** `sivu` is the page's own wall; a named wall; or any `#rrggbb`. */
export type RoomWall = "sivu" | HerWall | HomeWall | `#${string}`;

const HEX = /^#[0-9a-f]{6}$/i;
const NAMED: Record<string, string> = { ...HER_WALLS, ...HOME_WALLS };

export const isRoomWall = (value: unknown): value is RoomWall =>
  typeof value === "string" && (value === "sivu" || value in NAMED || HEX.test(value));

export const isCustomWall = (value: string): boolean => HEX.test(value);

/** The colour a wall setting paints, given the page's own wall. */
export function wallHex(value: string, pageWall: string): string {
  if (value === "sivu") return pageWall;
  return NAMED[value] ?? (HEX.test(value) ? value.toLowerCase() : pageWall);
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;

/** Relative brightness, 0 to 1, of a `#rrggbb` (the same weighting the site's walls use). */
export function luminance(hex: string): number {
  if (!HEX.test(hex)) return 1;
  return 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
}

/** A dark wall gets a stronger relief and darker light. */
export const tone = (hex: string): "dark" | "light" => (luminance(hex) < 0.42 ? "dark" : "light");
