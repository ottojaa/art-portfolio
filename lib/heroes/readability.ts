// Panoraama's readability rule: how readable centred text is on a banner made of a painting (or a detail of it),
// and how strong a soft shade behind the text must be to keep it readable. A plain function, so the site renders
// with it and the CMS can show its read-out live while she moves the sliders.
//
// It works from the brightness map made at upload (16 × 16 cells, each with its darkest 5 %, mean and brightest 5 %):
// which cells end up behind the text after the crop, focal point and zoom; how blur pulls each cell's extremes
// towards its mean; what contrast and opacity over the background colour do; then the brightest and darkest the
// background gets behind the text, against light and dark text. The text colour is picked automatically (unless she
// forces one) and the shade, tinted with the painting's own colour, is only as strong as needed.
// The constants were fitted in the design round against 120 measured screenshots: the predicted extremes were
// never less extreme than the real ones.
import type { LuminanceMap } from "@/lib/db/schema";
import { WALLS } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { luma, mix } from "@/lib/site/colour";

export const PANORAMA_EXTRA = { musta: "#141312", valkoinen: "#f7f5f0" } as const;
export const PANORAMA_HEIGHTS = { matala: 52, keski: 72, korkea: 88, koko: 100 } as const;
export type PanoramaHeight = keyof typeof PANORAMA_HEIGHTS;

export interface PanoramaSettings {
  focus: { x: number; y: number };
  zoom: number;
  blur: number;
  contrast: number;
  opacity: number;
  bg: string;
  ink: "auto" | "light" | "dark";
}

export interface PanoramaPicture {
  width: number;
  height: number;
  averageColour: string;
  luminance: LuminanceMap | null;
}

export interface View {
  /** The banner's size on screen, px. */
  w: number;
  h: number;
  /** Where the text sits in the banner, as shares: left, right, top, bottom. */
  box?: [number, number, number, number];
  /** Force a text colour (the header follows the heading's). */
  ink?: "light" | "dark";
  /** The contrast to aim for. */
  aim?: number;
}

export interface Readability {
  ink: "light" | "dark";
  /** Contrast before the shade. */
  before: number;
  /** The shade's strength, 0–0.85. */
  scrim: number;
  /** Contrast with the shade. */
  ratio: number;
  /** The shade's colour. */
  tint: string;
  busy: boolean;
  ok: boolean;
  forced: boolean;
}

const MODEL = { beta: 9, q: 1 };
const INK = { light: { hex: "#f6f1e9", g: 0.945 }, dark: { hex: "#1d1b18", g: 0.107 } };
const lin = (g: number) => (g <= 0.04045 ? g / 12.92 : ((g + 0.055) / 1.055) ** 2.4);
const unlin = (y: number) => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055);
const ratioOf = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** The banner's background colour: `auto` is the painting's own average colour, deepened. */
export function panoramaBackground(bg: string, picture: { averageColour: string }): string {
  if (!bg || bg === "auto") return mix(picture.averageColour, "#000000", 0.45);
  return (WALLS as Record<string, string>)[bg] ?? (PANORAMA_EXTRA as Record<string, string>)[bg] ?? (/^#[0-9a-f]{6}$/i.test(bg) ? bg : mix(picture.averageColour, "#000000", 0.45));
}

export const inkColour = (ink: "light" | "dark") => INK[ink].hex;

export function readability(settings: PanoramaSettings, picture: PanoramaPicture, view: View): Readability {
  const map = picture.luminance;
  const aspect = view.w / view.h, narrow = view.w < 760;
  const imageAspect = picture.width / picture.height, zoom = settings.zoom || 1;
  const fx = settings.focus.x / 100, fy = settings.focus.y / 100;
  let vw = 1, vh = 1; // the share of the image's width and height in view
  if (imageAspect > aspect) vw = aspect / imageAspect;
  else vh = imageAspect / aspect;
  vw /= zoom;
  vh /= zoom;
  const x0 = (1 - vw) * fx, y0 = (1 - vh) * fy;
  const box = view.box ?? (narrow ? [0.04, 0.96, 0.18, 0.86] : [0.2, 0.8, 0.22, 0.82]);
  const c = settings.contrast / 100, o = settings.opacity / 100, blur = settings.blur || 0;
  const bg = luma(panoramaBackground(settings.bg, picture));
  const look = (v: number) => o * clamp01((v - 0.5) * c + 0.5) + (1 - o) * bg; // contrast, then opacity over the colour
  let his: number[] = [], los: number[] = [];
  if (map && map.n > 0) {
    const n = map.n, cellPx = view.w / vw / n; // one cell's width on screen
    const k = 1 / (1 + blur / ((MODEL.beta * cellPx) / 100)); // blur flattens the detail inside a cell, less so in a big one
    const u0 = (x0 + box[0] * vw) * n, u1 = (x0 + box[1] * vw) * n;
    const v0 = (y0 + box[2] * vh) * n, v1 = (y0 + box[3] * vh) * n;
    for (let j = Math.max(0, Math.floor(v0)); j < Math.min(n, Math.ceil(v1)); j++) {
      for (let i = Math.max(0, Math.floor(u0)); i < Math.min(n, Math.ceil(u1)); i++) {
        const q = j * n + i, m = map.mid[q]! / 100;
        his.push(look(m + (map.hi[q]! / 100 - m) * k));
        los.push(look(m - (m - map.lo[q]! / 100) * k));
      }
    }
  }
  if (!his.length) {
    // No map: assume a busy picture.
    his = [look(0.85)];
    los = [look(0.15)];
  }
  his.sort((p, q) => p - q);
  los.sort((p, q) => q - p);
  const pick = (a: number[]) => a[Math.min(a.length - 1, Math.floor(MODEL.q * (a.length - 1) + 0.5))]!;
  const hi = pick(his), lo = pick(los);
  const rLight = ratioOf(lin(INK.light.g), lin(hi)), rDark = ratioOf(lin(lo), lin(INK.dark.g));
  const ink = view.ink ?? (settings.ink === "light" || settings.ink === "dark" ? settings.ink : rLight >= rDark ? "light" : "dark");
  const worst = ink === "light" ? hi : lo, before = ink === "light" ? rLight : rDark;
  // The shade keeps her colours: the painting's own colour, deepened for light text, paled for dark.
  const tint = ink === "light" ? mix(picture.averageColour, "#000000", 0.8) : mix(picture.averageColour, "#ffffff", 0.86);
  const S = luma(tint);
  let scrim = 0;
  // Over the 4.5 : 1 body text needs: the small eyebrow and caption sit where the map is coarsest.
  const aim = view.aim ?? 4.8;
  if (before < aim) {
    const target = ink === "light" ? unlin((lin(INK.light.g) + 0.05) / aim - 0.05) : unlin(aim * (lin(INK.dark.g) + 0.05) - 0.05);
    scrim = Math.min(0.85, Math.max(0, (worst - target) / (worst - S)));
  }
  const after = worst * (1 - scrim) + S * scrim;
  const ratio = ink === "light" ? ratioOf(lin(INK.light.g), lin(after)) : ratioOf(lin(after), lin(INK.dark.g));
  return { ink, before, scrim, ratio, tint, busy: hi - lo > 0.45, ok: ratio >= 4.5, forced: ink === settings.ink };
}

/** The banner and the site header over it, for one screen: the header follows the text colour and aims higher. */
export function readBanner(settings: PanoramaSettings, picture: PanoramaPicture, view: View, headerPx: number) {
  const text = readability(settings, picture, view);
  const header = headerPx
    ? readability(settings, picture, { ...view, box: [0, 1, 0, headerPx / view.h], ink: text.ink, aim: 5.2 })
    : { scrim: 0, ratio: text.ratio };
  return { text, header: { scrim: header.scrim, ratio: header.ratio } };
}

/** The banner's size before it is drawn: full width, the chosen share of the window's height. */
export function estimatedView(height: PanoramaHeight, screen: { w: number; h: number }): View {
  const share = PANORAMA_HEIGHTS[height] ?? 72;
  return { w: screen.w, h: Math.max(screen.w < 760 ? 420 : 0, (screen.h * share) / 100) };
}

/** The read-out the CMS shows under the settings. */
export function readNote(r: Readability): { level: "bad" | "fixed" | "good"; text: string } {
  const note = t.blocks.hero.readNote;
  const value = `${r.ratio.toFixed(1).replace(".", ",")} : 1`;
  if (!r.ok) return { level: "bad", text: note.bad(value, r.forced) };
  if (r.scrim > 0.02) return { level: "fixed", text: note.fixed(value, r.busy, Math.round(r.scrim * 100)) };
  return { level: "good", text: note.good(value) };
}
