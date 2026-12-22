// What the site needs to know about a painting's picture, measured once at upload. The calculations follow the
// design prototype's make_data.py: the palette, the colour families for the filter, and the brightness map that
// the Panoraama hero uses to keep its text readable.
import sharp from "sharp";
import type { LuminanceMap } from "@/lib/db/schema";
import type { RgbImage } from "./decode";
import { COLOUR_FAMILIES, type ColourFamily } from "./families";

const hex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** A copy no larger than `edge` on its long side (never enlarged), as raw RGB. */
export async function fitWithin(image: RgbImage, edge: number): Promise<RgbImage> {
  const { data, info } = await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 3 } })
    .resize(edge, edge, { fit: "inside", withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function rgbToHls(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, l, 0];
  const d = max - min;
  const s = l <= 0.5 ? d / (max + min) : d / (2 - max - min);
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h / 6 + 1) % 1;
  return [h, l, s];
}

/** Median cut: splits the pixels into `count` boxes of similar colour; each box's mean colour and size. */
export function quantize(image: RgbImage, count: number): { colour: [number, number, number]; pixels: number }[] {
  const n = image.width * image.height;
  const boxes: Uint32Array[] = [Uint32Array.from({ length: n }, (_, i) => i)];
  const channel = (i: number, c: number) => image.data[i * 3 + c]!;
  const spread = (box: Uint32Array) => {
    let best = 0, widest = -1;
    for (let c = 0; c < 3; c++) {
      let lo = 255, hi = 0;
      for (const i of box) {
        const v = channel(i, c);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo > widest) [best, widest] = [c, hi - lo];
    }
    return { c: best, range: widest };
  };
  while (boxes.length < count) {
    let pick = -1, score = 0, axis = 0;
    boxes.forEach((box, index) => {
      if (box.length < 2) return;
      const { c, range } = spread(box);
      if (range * box.length > score) [pick, score, axis] = [index, range * box.length, c];
    });
    if (pick === -1) break;
    const sorted = Uint32Array.from(boxes[pick]!).sort((a, b) => channel(a, axis) - channel(b, axis));
    const middle = sorted.length >> 1;
    boxes.splice(pick, 1, sorted.subarray(0, middle), sorted.subarray(middle));
  }
  return boxes.map((box) => {
    const sum = [0, 0, 0];
    for (const i of box) for (let c = 0; c < 3; c++) sum[c]! += channel(i, c);
    return { colour: sum.map((v) => v / box.length) as [number, number, number], pixels: box.length };
  });
}

/** The painting's characteristic colours: saturated ones covering a real share, each a distinct hue. */
export function palette(thumb: RgbImage, n = 4): string[] {
  const total = thumb.width * thumb.height;
  const candidates: { score: number; h: number; hex: string }[] = [];
  for (const { colour, pixels } of quantize(thumb, 24)) {
    const [r, g, b] = colour;
    const [h, l, s] = rgbToHls(r / 255, g / 255, b / 255);
    if (l > 0.88 || l < 0.1 || pixels / total < 0.01) continue;
    candidates.push({ score: s * (1 - Math.abs(l - 0.5)) * (pixels / total) ** 0.4, h, hex: hex(r, g, b) });
  }
  const chosen: { h: number; hex: string }[] = [];
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    if (chosen.every(({ h }) => Math.min(Math.abs(candidate.h - h), 1 - Math.abs(candidate.h - h)) > 0.06)) {
      chosen.push(candidate);
    }
    if (chosen.length === n) break;
  }
  return chosen.length ? chosen.map((c) => c.hex) : ["#888888"];
}

/** Which colour family a pixel belongs to (or none), by hue, saturation and value. */
export function familyOf(r8: number, g8: number, b8: number): ColourFamily | undefined {
  const r = r8 / 255, g = g8 / 255, b = b8 / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const v = max;
  const s = max > 0 ? (max - min) / Math.max(max, 1e-6) : 0;
  const d = Math.max(max - min, 1e-6);
  let h = max === r ? ((((g - b) / d) % 6) + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  const hue = (lo: number, hi: number) => h >= lo && h < hi;
  const chromatic = s >= 0.2 && v >= 0.22;
  const brown = chromatic && hue(10, 48) && v < 0.58;
  const pink = s >= 0.12 && s < 0.45 && v > 0.75 && (hue(0, 20) || hue(320, 361));
  // The order matches the prototype, where later rules overwrite earlier ones.
  if (brown) return "ruskea";
  if (pink) return "vaaleanpunainen";
  if (chromatic) {
    if (hue(0, 12) || hue(340, 361)) return "punainen";
    if (hue(12, 40)) return "oranssi";
    if (hue(40, 68)) return "keltainen";
    if (hue(68, 170)) return "vihreä";
    if (hue(170, 255)) return "sininen";
    if (hue(255, 300)) return "violetti";
    if (hue(300, 340)) return "vaaleanpunainen";
  }
  if (s < 0.14 && v > 0.82) return "valkoinen";
  if (v < 0.2) return "musta";
  return undefined;
}

/** The families covering at least 7 % of the painting (5 % for the rarer violet and pink), and every share ≥ 2 %. */
export function colourFamilies(thumb: RgbImage): { colours: ColourFamily[]; shares: Record<string, number> } {
  const counts = new Map<ColourFamily, number>();
  const n = thumb.width * thumb.height;
  for (let i = 0; i < n; i++) {
    const family = familyOf(thumb.data[i * 3]!, thumb.data[i * 3 + 1]!, thumb.data[i * 3 + 2]!);
    if (family) counts.set(family, (counts.get(family) ?? 0) + 1);
  }
  const share = (family: ColourFamily) => (counts.get(family) ?? 0) / n;
  const colours = COLOUR_FAMILIES.filter((f) => share(f) >= (f === "violetti" || f === "vaaleanpunainen" ? 0.05 : 0.07));
  const shares: Record<string, number> = {};
  for (const f of COLOUR_FAMILIES) if (share(f) >= 0.02) shares[f] = Math.round(share(f) * 1000) / 1000;
  return { colours, shares };
}

/** Linear-interpolated percentile of sorted values, as numpy computes it. */
function percentile(sorted: Float32Array, p: number) {
  const at = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(at), hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

/**
 * The brightness map: n × n cells, each with the 5th percentile, the mean and the 95th percentile of
 * gamma-encoded luma (0–100), from the 2400 px picture. The percentiles keep fine brushwork from hiding in a mean.
 */
export function luminanceMap(image: RgbImage, n = 16): LuminanceMap {
  const { width: W, height: H, data } = image;
  const lo: number[] = [], mid: number[] = [], hi: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const y0 = Math.floor((j * H) / n), y1 = Math.floor(((j + 1) * H) / n);
      const x0 = Math.floor((i * W) / n), x1 = Math.floor(((i + 1) * W) / n);
      const cell = new Float32Array(Math.max(1, (y1 - y0) * (x1 - x0)));
      let k = 0, sum = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const p = (y * W + x) * 3;
          const luma = 0.2126 * data[p]! + 0.7152 * data[p + 1]! + 0.0722 * data[p + 2]!;
          cell[k++] = luma;
          sum += luma;
        }
      }
      cell.sort();
      lo.push(Math.round(percentile(cell, 5) / 2.55));
      mid.push(Math.round(sum / Math.max(1, k) / 2.55));
      hi.push(Math.round(percentile(cell, 95) / 2.55));
    }
  }
  return { n, lo, mid, hi };
}

export function averageColour(image: RgbImage): string {
  const sum = [0, 0, 0];
  const n = image.width * image.height;
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) sum[c]! += image.data[i * 3 + c]!;
  return hex(sum[0]! / n, sum[1]! / n, sum[2]! / n);
}

/** A tiny picture to show, blurred, while the real one loads: a data: URL of a 24 px WebP. */
export async function blurredPreview(image: RgbImage): Promise<string> {
  const webp = await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 3 } })
    .resize(24, 24, { fit: "inside" })
    .webp({ quality: 50 })
    .toBuffer();
  return `data:image/webp;base64,${webp.toString("base64")}`;
}
