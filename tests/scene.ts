// Where a camera sees a flat painting's corners, for tests of photos shot at an angle.
type Point = { x: number; y: number };
type Quad = [Point, Point, Point, Point];

/**
 * Where a camera sees the corners of a `aspect`:1 rectangle turned `yaw` degrees left-right and `pitch` degrees
 * up-down, filling about `fill` of a `width` × `height` photo, with a focal length of `focal` × the photo's width.
 */
export function cameraCorners(width: number, height: number, aspect: number, yaw: number, pitch: number, focal = 1, fill = 0.6): Quad {
  const f = focal * width;
  const half = { w: aspect / 2, h: 0.5 };
  const a = (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  const corners3d = [
    [-half.w, -half.h],
    [half.w, -half.h],
    [half.w, half.h],
    [-half.w, half.h]
  ].map(([x, y]) => {
    // Turn about the vertical axis, then the horizontal one.
    const x1 = x! * Math.cos(a), z1 = x! * Math.sin(a);
    const y2 = y! * Math.cos(b) - z1 * Math.sin(b), z2 = y! * Math.sin(b) + z1 * Math.cos(b);
    return { x: x1, y: y2, z: z2 };
  });
  // Distance so the rectangle fills about `fill` of the photo's width.
  const distance = (f * aspect) / (fill * width);
  const projected = corners3d.map((p) => ({ x: (f * p.x) / (p.z + distance), y: (f * p.y) / (p.z + distance) }));
  return projected.map((p) => ({ x: width / 2 + p.x, y: height / 2 + p.y })) as Quad;
}
