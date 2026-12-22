// The maths of "Kokeile omalla seinällä": the painting on a photo of the visitor's own wall. Everything here is in the
// photo's own pixels unless it says otherwise. Nothing here touches the network or storage.
import type { Size } from "./layout";

export type Point = [number, number];
/** The painting's corners in the photo: top left, top right, bottom right, bottom left. */
export type Quad = [Point, Point, Point, Point];

/** A photo is drawn into a canvas no longer than this on its long edge, so a 50 MP photo doesn't hold the page. */
export const MAX_PHOTO_EDGE = 2560;

/** The size a photo is worked on at: its own, or scaled down to fit MAX_PHOTO_EDGE. */
export function workingSize(natural: Size, maxEdge = MAX_PHOTO_EDGE): Size {
  const k = Math.min(1, maxEdge / Math.max(natural.w, natural.h));
  return { w: Math.max(1, Math.round(natural.w * k)), h: Math.max(1, Math.round(natural.h * k)) };
}

/** Until a length is typed, a guess: what is shown of the photo is about 3 m of wall across. */
export const GUESS_WALL_CM = 300;

/** At most this share of what is shown, each way, until a length is typed: the wall must stay readable to measure on. */
export const GUESS_MAX_SHARE = 0.5;

/**
 * The first guess of pixels per cm: about 3 m of wall across what is shown of the photo (all of it on a wide screen,
 * a strip of a landscape photo on a phone), but smaller when that would make the painting (its size as it hangs, in
 * cm) cover more than half of what is shown, either way.
 */
export function guessPixelsPerCm(photo: Size, hungCm: Size, shown: Size = photo): number {
  const seen = { w: Math.min(photo.w, shown.w), h: Math.min(photo.h, shown.h) };
  return Math.min(seen.w / GUESS_WALL_CM, (GUESS_MAX_SHARE * seen.w) / hungCm.w, (GUESS_MAX_SHARE * seen.h) / hungCm.h);
}

/** Pixels per cm in the photo: from the scale line and the length typed, or the guess. */
export function pixelsPerCm(a: Point, b: Point, cm: number | null, guess: number): number {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return cm && cm > 0 && length > 0 ? length / cm : guess;
}

/** The painting's size in photo pixels, as it hangs (turned: width and height swapped). */
export function paintingPixels(outer: Size, ppc: number, turned: boolean): Size {
  return turned ? { w: outer.h * ppc, h: outer.w * ppc } : { w: outer.w * ppc, h: outer.h * ppc };
}

/** An upright rectangle of this size centred on a point. */
export function rectQuad(centre: Point, size: Size): Quad {
  const [cx, cy] = centre, hw = size.w / 2, hh = size.h / 2;
  return [
    [cx - hw, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy + hh],
    [cx - hw, cy + hh]
  ];
}

export const centroid = (q: Quad): Point => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];

/** The quad grown or shrunk about its centre: a new scale keeps the painting where it is and its angle. */
export function scaleQuad(q: Quad, ratio: number): Quad {
  const [cx, cy] = centroid(q);
  return q.map(([x, y]) => [cx + (x - cx) * ratio, cy + (y - cy) * ratio]) as Quad;
}

export const moveQuad = (q: Quad, dx: number, dy: number): Quad => q.map(([x, y]) => [x + dx, y + dy]) as Quad;

/** The quad moved, but never so far that its centre leaves the photo: it may be cut off at an edge, never lost. */
export function moveQuadWithin(q: Quad, dx: number, dy: number, photo: Size): Quad {
  const [cx, cy] = centroid(q);
  const x = Math.min(photo.w, Math.max(0, cx + dx)), y = Math.min(photo.h, Math.max(0, cy + dy));
  return moveQuad(q, x - cx, y - cy);
}

/** Whether a point is inside the (convex) quad. */
export function inQuad(q: Quad, [x, y]: Point): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i]!, [bx, by] = q[(i + 1) % 4]!;
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (c !== 0) {
      if (sign && Math.sign(c) !== sign) return false;
      sign = Math.sign(c);
    }
  }
  return true;
}

/** The quad's top edge length: how wide the painting is drawn, for keeping the angle when the scale changes. */
export const topWidth = (q: Quad) => Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);

export const clampPoint = ([x, y]: Point, photo: Size): Point => [Math.min(photo.w, Math.max(0, x)), Math.min(photo.h, Math.max(0, y))];

/**
 * The projective map from the painting's own rectangle (w × h, origin top left) onto the four corners, as the 16
 * numbers of a CSS `matrix3d`, column by column. A true perspective transform, so frame and mat foreshorten correctly.
 */
export function homography(w: number, h: number, q: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (sx * dy2 - dx2 * sy) / den, hh = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1, b = x3 - x0 + hh * x3, d = y1 - y0 + g * y1, e = y3 - y0 + hh * y3;
  return [a / w, d / w, 0, g / w, b / h, e / h, 0, hh / h, 0, 0, 1, 0, x0, y0, 0, 1];
}

/** Where a point of the painting's rectangle lands under `homography`. */
export function project(m: number[], [u, v]: Point): Point {
  const X = m[0]! * u + m[4]! * v + m[12]!, Y = m[1]! * u + m[5]! * v + m[13]!, W = m[3]! * u + m[7]! * v + m[15]!;
  return [X / W, Y / W];
}

/** Pixels of the photo, scaled down for sampling: RGBA rows as a canvas gives them. */
export interface Samples {
  data: Uint8ClampedArray;
  w: number;
  h: number;
  /** Samples per photo pixel. */
  k: number;
}

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The photo's white: its brightest broad areas (the 97th percentile of brightness), at least 150 of 255. */
export function photoWhite(s: Samples): number {
  const ls: number[] = [];
  for (let i = 0; i < s.data.length; i += 16) ls.push(luma(s.data[i]!, s.data[i + 1]!, s.data[i + 2]!));
  ls.sort((x, y) => x - y);
  return Math.max(150, ls[Math.floor(ls.length * 0.97)] ?? 255);
}

export interface WallLight {
  /** Brightness for the painting, 1 = as it is. */
  brightness: number;
  /** A colour cast to multiply the painting by, each channel 0.55 to 1. */
  tint: [number, number, number];
}

/**
 * Blending in: the painting takes the brightness and colour of the light on the wall around it. The wall in a ring
 * around the painting (outside it, 40 % of its size each way) is compared with the photo's white: a wall in shade
 * darkens the painting, a light wall in full light leaves it as it is.
 */
export function wallLight(s: Samples, white: number, q: Quad): WallLight | null {
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys);
  const x0 = Math.max(0, Math.floor((Math.min(...xs) - W * 0.4) * s.k)), x1 = Math.min(s.w, Math.floor((Math.max(...xs) + W * 0.4) * s.k));
  const y0 = Math.max(0, Math.floor((Math.min(...ys) - H * 0.4) * s.k)), y1 = Math.min(s.h, Math.floor((Math.max(...ys) + H * 0.4) * s.k));
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      if (inQuad(q, [x / s.k, y / s.k])) continue;
      const i = (y * s.w + x) * 4;
      r += s.data[i]!;
      g += s.data[i + 1]!;
      b += s.data[i + 2]!;
      n++;
    }
  }
  if (!n) return null;
  r /= n;
  g /= n;
  b /= n;
  const brightness = Math.min(1.02, Math.max(0.45, (luma(r, g, b) / white) * 1.06));
  const m = Math.max(r, g, b) || 1;
  const tint = [r / m, g / m, b / m].map((c) => 0.55 + 0.45 * c) as [number, number, number];
  return { brightness, tint };
}

/** How the photo is shown on the stage: photo px → screen px is `scale`, then the photo's top left at (x, y). */
export interface PhotoView {
  scale: number;
  x: number;
  y: number;
}

/** The whole photo, centred: the smallest zoom. */
export const containScale = (photo: Size, stage: Size) => Math.min(stage.w / photo.w, stage.h / photo.h);
/** The photo filling the stage, cropped. */
export const coverScale = (photo: Size, stage: Size) => Math.max(stage.w / photo.w, stage.h / photo.h);
/** The closest zoom: a photo pixel at four screen px, or the cover zoom if that is closer. */
export const maxScale = (photo: Size, stage: Size) => Math.max(coverScale(photo, stage), containScale(photo, stage) * 4);

/**
 * The view kept in bounds: never smaller than the whole photo, and never panned so far that the stage shows past the
 * photo's edge (a photo smaller than the stage on one axis is centred on it).
 */
export function clampView(v: PhotoView, photo: Size, stage: Size): PhotoView {
  const scale = Math.min(maxScale(photo, stage), Math.max(containScale(photo, stage), v.scale));
  const w = photo.w * scale, h = photo.h * scale;
  const x = w <= stage.w ? (stage.w - w) / 2 : Math.min(0, Math.max(stage.w - w, v.x));
  const y = h <= stage.h ? (stage.h - h) / 2 : Math.min(0, Math.max(stage.h - h, v.y));
  return { scale, x, y };
}

/** Zoom to `scale` keeping the screen point `at` still. */
export function zoomView(v: PhotoView, scale: number, at: Point, photo: Size, stage: Size): PhotoView {
  const px = (at[0] - v.x) / v.scale, py = (at[1] - v.y) / v.scale;
  const next = clampView({ ...v, scale }, photo, stage);
  return clampView({ scale: next.scale, x: at[0] - px * next.scale, y: at[1] - py * next.scale }, photo, stage);
}

/**
 * The first view of a photo. A photo much wider than the stage (a landscape photo on a phone held upright) would be a
 * thin strip: it fills the stage's height instead, centred on the painting, and the visitor pans along it.
 * Otherwise the whole photo shows.
 */
export function initialView(photo: Size, stage: Size, focus: Point): PhotoView {
  const contain = containScale(photo, stage);
  const shown = (photo.h * contain) / stage.h;
  const scale = shown < 0.7 ? Math.min(coverScale(photo, stage), contain * 2.2) : contain;
  return clampView({ scale, x: stage.w / 2 - focus[0] * scale, y: stage.h / 2 - focus[1] * scale }, photo, stage);
}

/** A file the browser couldn't open: HEIC (Chrome and Firefox can't), or anything else. */
export const isHeic = (file: { type: string; name: string }) => /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
