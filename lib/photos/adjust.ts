// Her light fix for a crop: lighter or darker, warmer or cooler. The same arithmetic runs in the browser for the
// live preview and on the server for the web pictures, so what she sees is what she gets. Originals are never touched.
import type { LightAdjust } from "@/lib/db/schema";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const NO_ADJUST: LightAdjust = { brightness: 0, warmth: 0 };

export function isNoAdjust(adjust: LightAdjust | null | undefined): boolean {
  return !adjust || (Math.abs(adjust.brightness) < 0.005 && Math.abs(adjust.warmth) < 0.005);
}

/** Keeps each value between -1 and 1, and anything that isn't a number at 0. */
export function cleanAdjust(value: unknown): LightAdjust | null {
  if (!value || typeof value !== "object") return null;
  const read = (key: string) => {
    const n = Number((value as Record<string, unknown>)[key]);
    return Number.isFinite(n) ? clamp(Math.round(n * 100) / 100, -1, 1) : 0;
  };
  const adjust = { brightness: read("brightness"), warmth: read("warmth") };
  return isNoAdjust(adjust) ? null : adjust;
}

/** One lookup table per channel (red, green, blue): 256 values each. */
export function adjustTables({ brightness, warmth }: LightAdjust): [Uint8Array, Uint8Array, Uint8Array] {
  // Brightness as a gamma curve, so whites stay white and blacks stay black; warmth tilts red against blue.
  const gamma = Math.pow(2, -0.8 * clamp(brightness, -1, 1));
  const tilt = 0.12 * clamp(warmth, -1, 1);
  const gains = [1 + tilt, 1 + tilt * 0.25, 1 - tilt];
  return gains.map((gain) => {
    const table = new Uint8Array(256);
    for (let v = 0; v < 256; v++) table[v] = clamp(Math.round(255 * Math.pow(v / 255, gamma) * gain), 0, 255);
    return table;
  }) as [Uint8Array, Uint8Array, Uint8Array];
}

/** Applies the fix in place to pixels with `channels` bytes each (3 for RGB, 4 for a canvas's RGBA). */
export function applyAdjust(data: Uint8Array | Uint8ClampedArray, channels: 3 | 4, adjust: LightAdjust | null | undefined) {
  if (isNoAdjust(adjust)) return;
  const [r, g, b] = adjustTables(adjust!);
  for (let i = 0; i < data.length; i += channels) {
    data[i] = r[data[i]!]!;
    data[i + 1] = g[data[i + 1]!]!;
    data[i + 2] = b[data[i + 2]!]!;
  }
}
