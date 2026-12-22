// How a work is drawn and described from the fields she entered: its frame, mat and glazing, its true outer size
// (frame and mat included, which every true-size view uses) and the rows of its label.
import { t } from "@/lib/labels";
import type { FrameFields, PublicArtwork } from "./types";

export type FrameKind = "none" | "puu" | "musta" | "valkoinen";
export type GlazingKind = "none" | "lasi" | "akryyli";

export interface Framing {
  kind: FrameKind;
  /** Her own words for a frame the site doesn't know; drawn as wood. */
  words: string | null;
  frameCm: number;
  matCm: number;
  glazing: GlazingKind;
}

/** The frame widths a new frame starts with when she gives none. */
export const DEFAULT_FRAME_CM: Record<Exclude<FrameKind, "none">, number> = { puu: 3, musta: 2.5, valkoinen: 2.5 };

export function framing(work: FrameFields): Framing {
  const raw = work.frame?.trim().toLowerCase() ?? "";
  if (!raw || raw === "none" || raw === "ei") return { kind: "none", words: null, frameCm: 0, matCm: 0, glazing: "none" };
  const known = raw === "puu" || raw === "musta" || raw === "valkoinen";
  const kind: Exclude<FrameKind, "none"> = known ? raw : "puu";
  const frameCm = work.frameWidthCm && work.frameWidthCm > 0 ? work.frameWidthCm : DEFAULT_FRAME_CM[kind];
  const matCm = work.mat && work.matWidthCm && work.matWidthCm > 0 ? work.matWidthCm : 0;
  const glazing: GlazingKind = work.glazing === "lasi" || work.glazing === "akryyli" ? work.glazing : "none";
  return { kind, words: known ? null : work.frame!.trim(), frameCm, matCm, glazing };
}

export interface Size {
  w: number;
  h: number;
}

/** The painting's size, or a stand-in square when she hasn't given one (drafts only; published works have one). */
export const paintingSize = (work: { widthCm: number | null; heightCm: number | null }): Size => ({
  w: work.widthCm ?? 60,
  h: work.heightCm ?? 60
});

/** The outer size: the painting plus mat and frame on every side. */
export function outerSize(work: FrameFields & { widthCm: number | null; heightCm: number | null }): Size {
  const f = framing(work), size = paintingSize(work), edge = 2 * (f.frameCm + f.matCm);
  return { w: size.w + edge, h: size.h + edge };
}

const number = new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 });
export const cm = (value: number) => number.format(value);
export const sizeText = (s: Size) => t.artwork.sizeValue(cm(s.w), cm(s.h));
const capitalise = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export function frameText(f: Framing): string {
  if (f.kind === "none") return t.artwork.frameNone;
  const name = f.words ?? t.artwork.frameKinds[f.kind];
  const parts = [t.work.frameText(name.toLowerCase(), cm(f.frameCm)), f.matCm ? t.work.matText(cm(f.matCm)) : t.work.noMat];
  if (f.glazing !== "none") parts.push(t.artwork.glazings[f.glazing].toLowerCase());
  return capitalise(parts.join(", "));
}

const label = (map: Record<string, string>, key: string) => map[key] ?? key;

export interface LabelRow {
  key: string;
  value: string;
  sub?: string;
}

/** The label on the artwork page, in order: size, support, media, frame, hanging, colours. */
export function labelRows(work: PublicArtwork): LabelRow[] {
  const f = framing(work);
  const rows: LabelRow[] = [];
  if (work.widthCm && work.heightCm) {
    rows.push({
      key: t.artwork.size,
      value: sizeText(paintingSize(work)),
      sub: f.kind === "none" ? undefined : t.work.framedSize(sizeText(outerSize(work)))
    });
  }
  const support = work.support === "muu" && work.supportOther ? work.supportOther : label(t.artwork.supports, work.support);
  rows.push({ key: t.artwork.support, value: capitalise(support) });
  rows.push({
    key: t.artwork.media,
    value: work.media.length ? capitalise(work.media.map((m) => label(t.artwork.knownMedia, m).toLowerCase()).join(", ")) : "–"
  });
  rows.push({ key: t.artwork.frame, value: frameText(f) });
  if (work.hangsBothWays) rows.push({ key: t.work.hanging, value: t.work.turnable });
  if (work.colours.length) rows.push({ key: t.artwork.colours, value: work.colours.map((c) => label(t.colours, c).toLowerCase()).join(", ") });
  return rows;
}

/** Frame and mat as CSS padding in % of the outer width (the same cm on every side), for the drawn frame. */
export function frameStyle(work: FrameFields & { widthCm: number | null; heightCm: number | null }) {
  const f = framing(work), outer = outerSize(work);
  const fp = (f.frameCm / outer.w) * 100;
  const mp = f.matCm ? (f.matCm / (outer.w - 2 * f.frameCm)) * 100 : 0;
  return { "--fp": `${fp.toFixed(3)}%`, "--mp": `${mp.toFixed(3)}%` } as React.CSSProperties;
}
