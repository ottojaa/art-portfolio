import type { Corners, Point } from "@/lib/db/schema";
import type { RgbImage } from "./decode";

/** The largest straightened picture kept: about 36 megapixels, 6000 px on the long edge. */
const MAX_EDGE = 6000;
const MAX_PIXELS = 36_000_000;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Corners must lie inside the photo and go round the painting clockwise from the top left, without crossing. */
export function cornersProblem(corners: Corners, width: number, height: number): boolean {
  const inside = corners.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height);
  if (!inside) return true;
  for (let i = 0; i < 4; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const c = corners[(i + 2) % 4]!;
    // In image coordinates (y down) a clockwise turn has a positive cross product.
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return true;
  }
  return false;
}

/** Width / height of the quadrilateral, from its opposite edges: a rough guide, distorted by perspective. */
export function cornersAspect([tl, tr, br, bl]: Corners): number {
  return (distance(tl, tr) + distance(bl, br)) / (distance(tl, bl) + distance(tr, br));
}

/** The output size: the photo's own detail along the painting's edges, in the painting's real shape. */
export function straightenedSize(corners: Corners, aspect: number) {
  const [tl, tr, br, bl] = corners;
  const across = Math.max(distance(tl, tr), distance(bl, br));
  const down = Math.max(distance(tl, bl), distance(tr, br));
  let width = Math.max(across, down * aspect);
  let height = width / aspect;
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));
  return { width, height };
}

/**
 * Maps the unit square onto the quadrilateral (Heckbert's square-to-quad projective mapping):
 * (0,0) → top left, (1,0) → top right, (1,1) → bottom right, (0,1) → bottom left.
 */
export function squareToQuad([p0, p1, p2, p3]: Corners) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0, h = 0;
  if (dx3 !== 0 || dy3 !== 0) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / den;
    h = (dx1 * dy3 - dx3 * dy1) / den;
  }
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y;
  return (u: number, v: number): [number, number] => {
    const w = g * u + h * v + 1;
    return [(a * u + b * v + c) / w, (d * u + e * v + f) / w];
  };
}

/** The painting cut out of the photo along its corners and straightened to `size`, sampled bilinearly. */
export function straighten(source: RgbImage, corners: Corners, size: { width: number; height: number }): RgbImage {
  const map = squareToQuad(corners);
  const { width: sw, height: sh, data: src } = source;
  const out = Buffer.alloc(size.width * size.height * 3);
  const maxX = sw - 1, maxY = sh - 1;
  let o = 0;
  for (let j = 0; j < size.height; j++) {
    const v = (j + 0.5) / size.height;
    for (let i = 0; i < size.width; i++) {
      const [mx, my] = map((i + 0.5) / size.width, v);
      // Pixel centres sit at +0.5; clamp to the photo's edge.
      const x = Math.min(Math.max(mx - 0.5, 0), maxX);
      const y = Math.min(Math.max(my - 0.5, 0), maxY);
      const x0 = Math.floor(x), y0 = Math.floor(y);
      const x1 = Math.min(x0 + 1, maxX), y1 = Math.min(y0 + 1, maxY);
      const fx = x - x0, fy = y - y0;
      const i00 = (y0 * sw + x0) * 3, i10 = (y0 * sw + x1) * 3, i01 = (y1 * sw + x0) * 3, i11 = (y1 * sw + x1) * 3;
      for (let ch = 0; ch < 3; ch++) {
        const top = src[i00 + ch]! + (src[i10 + ch]! - src[i00 + ch]!) * fx;
        const bottom = src[i01 + ch]! + (src[i11 + ch]! - src[i01 + ch]!) * fx;
        out[o++] = Math.round(top + (bottom - top) * fy);
      }
    }
  }
  return { data: out, width: size.width, height: size.height };
}

export function wholePhoto(width: number, height: number): Corners {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height }
  ];
}
