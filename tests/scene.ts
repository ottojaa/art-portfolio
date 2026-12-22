// Makes test photos of a painting hanging on a wall, shot at an angle like a phone photo: a picture warped by a
// real camera's perspective onto a brick or plaster wall. Plain pixels, no files.

export interface Rgb {
  data: Buffer;
  width: number;
  height: number;
}
type Point = { x: number; y: number };
type Quad = [Point, Point, Point, Point];

/** A seeded random number generator, so test photos are the same every run. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A wall: red brick with pale joints, or warm plaster; with soft light falling off to one side. */
export function wall(width: number, height: number, kind: "brick" | "plaster", seed = 1): Rgb {
  const rand = random(seed);
  const data = Buffer.alloc(width * height * 3);
  const brickH = Math.max(6, Math.round(height / 28));
  const brickW = brickH * 3;
  const tints = Array.from({ length: 4096 }, () => 0.85 + rand() * 0.3);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / brickH);
    for (let x = 0; x < width; x++) {
      const light = 0.8 + 0.25 * (1 - x / width);
      const noise = (rand() - 0.5) * 18;
      let rgb: [number, number, number];
      if (kind === "brick") {
        const shifted = x + (row % 2) * (brickW / 2);
        const joint = y % brickH < 2 || shifted % brickW < 2;
        const tint = tints[(row * 131 + Math.floor(shifted / brickW)) % tints.length]!;
        rgb = joint ? [205, 198, 186] : [150 * tint, 72 * tint, 55 * tint];
      } else {
        rgb = [226, 216, 198];
      }
      const i = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, Math.round(rgb[c]! * light + noise)));
    }
  }
  return { data, width, height };
}

/** A painting-like picture: bands and discs of strong colour. */
export function painting(width: number, height: number, seed = 2): Rgb {
  const rand = random(seed);
  const colours: [number, number, number][] = [
    [214, 104, 38],
    [32, 54, 112],
    [226, 190, 60],
    [126, 30, 44],
    [120, 170, 210]
  ];
  const discs = Array.from({ length: 7 }, () => ({ x: rand() * width, y: rand() * height, r: (0.1 + rand() * 0.25) * Math.min(width, height), c: Math.floor(rand() * colours.length) }));
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let c = Math.floor((y / height) * 3 + (x / width) * 2) % colours.length;
      for (const d of discs) if ((x - d.x) ** 2 + (y - d.y) ** 2 < d.r ** 2) c = d.c;
      const noise = (rand() - 0.5) * 14;
      const i = (y * width + x) * 3;
      for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, Math.round(colours[c]![k]! + noise)));
    }
  }
  return { data, width, height };
}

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

/** The projective map from the unit square to `quad`, as a 3 × 3 matrix (row major). */
function squareToQuadMatrix([p0, p1, p2, p3]: Quad): number[] {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den;
  const h = (dx1 * dy3 - dx3 * dy1) / den;
  return [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x, p0.x, p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y, p0.y, g, h, 1];
}

function invert(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
}

/** `picture` drawn onto `background` with its corners at `quad`. */
export function hang(background: Rgb, picture: Rgb, quad: Quad): Rgb {
  const inverse = invert(squareToQuadMatrix(quad));
  const out = Buffer.from(background.data);
  for (let y = 0; y < background.height; y++) {
    for (let x = 0; x < background.width; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w = inverse[6]! * px + inverse[7]! * py + inverse[8]!;
      const u = (inverse[0]! * px + inverse[1]! * py + inverse[2]!) / w;
      const v = (inverse[3]! * px + inverse[4]! * py + inverse[5]!) / w;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const sx = Math.min(picture.width - 1, Math.floor(u * picture.width));
      const sy = Math.min(picture.height - 1, Math.floor(v * picture.height));
      picture.data.copy(out, (y * background.width + x) * 3, (sy * picture.width + sx) * 3, (sy * picture.width + sx) * 3 + 3);
    }
  }
  return { data: out, width: background.width, height: background.height };
}
