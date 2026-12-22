// The real shape of a photographed rectangle, from its four corners in the photo. A painting shot at an angle has
// its far edge drawn shorter, so the corners' own edge lengths give the wrong shape; this undoes the perspective.
import type { Corners } from "@/lib/db/schema";
import { cornersAspect } from "./perspective";

type Vec3 = [number, number, number];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Width / height of the painting itself, estimated from where its corners are in a photo of `width` × `height`
 * pixels. Uses the camera's focal length recovered from the corners (Zhang & He, "Whiteboard scanning and image
 * enhancement", 2007), with the photo's centre as the optical centre. When the corners are too close to a
 * parallelogram to recover a focal length (a photo taken nearly straight on), the edge lengths are used instead,
 * which in that case are right.
 */
export function estimateAspect(corners: Corners, width: number, height: number): number {
  const [tl, tr, br, bl] = corners;
  const cx = width / 2;
  const cy = height / 2;
  const m = (p: { x: number; y: number }): Vec3 => [p.x - cx, p.y - cy, 1];
  const m1 = m(tl), m2 = m(tr), m3 = m(bl), m4 = m(br);
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3);
  const k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
  const n2: Vec3 = [k2 * m2[0] - m1[0], k2 * m2[1] - m1[1], k2 * m2[2] - m1[2]];
  const n3: Vec3 = [k3 * m3[0] - m1[0], k3 * m3[1] - m1[1], k3 * m3[2] - m1[2]];
  const rough = cornersAspect(corners);
  if (!Number.isFinite(k2) || !Number.isFinite(k3)) return rough;

  const long = Math.max(width, height);
  const denominator = n2[2] * n3[2];
  const f2 = Math.abs(denominator) > 1e-9 ? -(n2[0] * n3[0] + n2[1] * n3[1]) / denominator : NaN;
  // A phone's focal length is about its photo's long edge (0.5 to 3 times, from wide to zoomed). Anything else
  // means the perspective is too slight to measure.
  if (!(f2 > (0.4 * long) ** 2 && f2 < (4 * long) ** 2)) {
    return Math.sqrt((n2[0] ** 2 + n2[1] ** 2) / (n3[0] ** 2 + n3[1] ** 2)) || rough;
  }
  const ratio2 = (n2[0] ** 2 / f2 + n2[1] ** 2 / f2 + n2[2] ** 2) / (n3[0] ** 2 / f2 + n3[1] ** 2 / f2 + n3[2] ** 2);
  const ratio = Math.sqrt(ratio2);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : rough;
}

/** How far the corners' shape is from the size she typed: 1 is a match, 1.2 is 20 % off either way. */
export function shapeMismatch(corners: Corners, width: number, height: number, widthCm: number, heightCm: number): number {
  const measured = estimateAspect(corners, width, height);
  const typed = widthCm / heightCm;
  return Math.max(measured / typed, typed / measured);
}
