// Suggests a painting's four corners in a photo of it on a wall. Runs in the browser on a small copy of the photo
// (a few hundred pixels across), so it has no dependencies. It looks for straight edges (a Hough transform over the
// photo's gradients), then for the four-sided shape whose every edge is a clear step from one colour to another, as a
// painting's edge against a wall is. Thin lines (brick joints, cables) are not steps, so they score low. It returns
// nothing unless it is confident: a wrong suggestion would cost her more than none.
import type { Corners, Point } from "@/lib/db/schema";
import { cornersProblem } from "./perspective";

export interface PixelImage {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  /** 3 for RGB, 4 for a canvas's RGBA. */
  channels: 3 | 4;
}

export interface CornerSuggestion {
  corners: Corners;
  /** 0 to 1: the share of the weakest edge's length that is a clear step. */
  confidence: number;
}

interface Line {
  theta: number;
  rho: number;
  votes: number;
}

const DEG = Math.PI / 180;
const THETA_STEPS = 180;
/** How clear a step must be, as the mean difference of the colour channels across the edge (0 to 1). */
const STEP = 0.075;
const MIN_CONFIDENCE = 0.55;

/** Red, green and blue planes as floats, lightly blurred so that canvas weave and noise don't read as edges. */
function planes(image: PixelImage) {
  const { width: w, height: h, data, channels } = image;
  const out = [0, 1, 2].map(() => new Float32Array(w * h));
  for (let i = 0, p = 0; p < w * h; i += channels, p++) {
    out[0]![p] = data[i]! / 255;
    out[1]![p] = data[i + 1]! / 255;
    out[2]![p] = data[i + 2]! / 255;
  }
  return out.map((plane) => boxBlur(boxBlur(plane, w, h), w, h));
}

function boxBlur(src: Float32Array, w: number, h: number) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = src[y * w + Math.max(0, x - 1)]!, b = src[y * w + x]!, c = src[y * w + Math.min(w - 1, x + 1)]!;
      tmp[y * w + x] = (a + b + c) / 3;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = tmp[Math.max(0, y - 1) * w + x]!, b = tmp[y * w + x]!, c = tmp[Math.min(h - 1, y + 1) * w + x]!;
      dst[y * w + x] = (a + b + c) / 3;
    }
  }
  return dst;
}

/** Straight lines in the photo, strongest first: (θ, ρ) with x·cos θ + y·sin θ = ρ, θ the line's normal. */
function houghLines(rgb: Float32Array[], w: number, h: number, count: number, offset: number): Line[] {
  // The gradient of whichever colour changes most: a blue painting on a red brick wall can be the same grey.
  const gx = new Float32Array(w * h);
  const gy = new Float32Array(w * h);
  const magnitude = new Float32Array(w * h);
  for (const plane of rgb) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const at = (dx: number, dy: number) => plane[(y + dy) * w + x + dx]!;
        const sx = at(1, -1) + 2 * at(1, 0) + at(1, 1) - at(-1, -1) - 2 * at(-1, 0) - at(-1, 1);
        const sy = at(-1, 1) + 2 * at(0, 1) + at(1, 1) - at(-1, -1) - 2 * at(0, -1) - at(1, -1);
        const p = y * w + x;
        const m = Math.hypot(sx, sy);
        if (m > magnitude[p]!) {
          gx[p] = sx;
          gy[p] = sy;
          magnitude[p] = m;
        }
      }
    }
  }
  const sorted = Float32Array.from(magnitude).sort();
  const threshold = Math.max(0.08, sorted[Math.floor(sorted.length * 0.75)]!);
  const diagonal = Math.ceil(Math.hypot(w, h));
  const rhos = 2 * diagonal + 1;
  const accumulator = new Float32Array(THETA_STEPS * rhos);
  const cos = Float64Array.from({ length: THETA_STEPS }, (_, t) => Math.cos(t * DEG));
  const sin = Float64Array.from({ length: THETA_STEPS }, (_, t) => Math.sin(t * DEG));
  // The photo's own border is not an edge of anything.
  const inset = offset + 2;
  for (let y = inset; y < h - inset; y++) {
    for (let x = inset; x < w - inset; x++) {
      const p = y * w + x;
      if (magnitude[p]! < threshold) continue;
      // Votes are weighed by how clear a step the colour makes across the edge, not by the gradient alone: either
      // side of a thin line (a brick joint) has a strong gradient but no step.
      const nx = gx[p]! / magnitude[p]!, ny = gy[p]! / magnitude[p]!;
      let m = 0;
      for (const plane of rgb) m += Math.abs(sample(plane, w, h, x + nx * offset, y + ny * offset) - sample(plane, w, h, x - nx * offset, y - ny * offset));
      m /= 3;
      if (m < STEP) continue;
      // Vote only near the gradient's own direction: a pixel on an edge belongs to lines across its gradient.
      let normal = Math.round(Math.atan2(gy[p]!, gx[p]!) / DEG);
      normal = ((normal % 180) + 180) % 180;
      for (let d = -6; d <= 6; d++) {
        const t = (normal + d + THETA_STEPS) % THETA_STEPS;
        const rho = Math.round(x * cos[t]! + y * sin[t]!) + diagonal;
        accumulator[t * rhos + rho]! += m;
      }
    }
  }
  const peaks: Line[] = [];
  for (let t = 0; t < THETA_STEPS; t++) {
    for (let r = 0; r < rhos; r++) {
      const votes = accumulator[t * rhos + r]!;
      if (votes > 0) peaks.push({ theta: t * DEG, rho: r - diagonal, votes });
    }
  }
  peaks.sort((a, b) => b.votes - a.votes);
  const lines: Line[] = [];
  const near = (a: Line, b: Line) => {
    const dTheta = Math.abs(a.theta - b.theta);
    if (dTheta < 4 * DEG) return Math.abs(a.rho - b.rho) < 6;
    // Lines either side of θ = 0/180° are the same line with ρ negated.
    if (Math.PI - dTheta < 4 * DEG) return Math.abs(a.rho + b.rho) < 6;
    return false;
  };
  for (const peak of peaks) {
    if (lines.length >= count) break;
    if (!lines.some((line) => near(line, peak))) lines.push(peak);
  }
  return lines;
}

function intersect(a: Line, b: Line): Point | null {
  const det = Math.cos(a.theta) * Math.sin(b.theta) - Math.sin(a.theta) * Math.cos(b.theta);
  if (Math.abs(det) < 1e-6) return null;
  return {
    x: (a.rho * Math.sin(b.theta) - b.rho * Math.sin(a.theta)) / det,
    y: (b.rho * Math.cos(a.theta) - a.rho * Math.cos(b.theta)) / det
  };
}

function sample(plane: Float32Array, w: number, h: number, x: number, y: number) {
  const xi = Math.min(w - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(h - 1, Math.max(0, Math.round(y)));
  return plane[yi * w + xi]!;
}

/** The share of an edge's length (its middle 90 %) where the colour steps clearly from one side to the other. */
function edgeSupport(rgb: Float32Array[], w: number, h: number, a: Point, b: Point, offset: number, most = 80) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < 1) return { coverage: 0, strength: 0 };
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  const samples = Math.max(Math.min(12, most), Math.min(most, Math.round(length / 3)));
  let hits = 0;
  let strength = 0;
  for (let i = 0; i < samples; i++) {
    const s = 0.05 + (0.9 * (i + 0.5)) / samples;
    const x = a.x + (b.x - a.x) * s;
    const y = a.y + (b.y - a.y) * s;
    let step = 0;
    for (const plane of rgb) {
      step += Math.abs(sample(plane, w, h, x + nx * offset, y + ny * offset) - sample(plane, w, h, x - nx * offset, y - ny * offset));
    }
    step /= 3;
    strength += step;
    if (step > STEP) hits++;
  }
  return { coverage: hits / samples, strength: strength / samples };
}

function quadScore(rgb: Float32Array[], w: number, h: number, quad: Corners, offset: number, samples = 80) {
  let weakest = 1;
  let total = 0;
  let strength = 0;
  for (let i = 0; i < 4; i++) {
    const edge = edgeSupport(rgb, w, h, quad[i]!, quad[(i + 1) % 4]!, offset, samples);
    weakest = Math.min(weakest, edge.coverage);
    total += edge.coverage;
    strength += edge.strength;
  }
  return { weakest, mean: total / 4, strength: strength / 4 };
}

function area(q: Corners) {
  let sum = 0;
  for (let i = 0; i < 4; i++) sum += q[i]!.x * q[(i + 1) % 4]!.y - q[(i + 1) % 4]!.x * q[i]!.y;
  return Math.abs(sum) / 2;
}

/** The step across the line from a to b at a point, `offset` pixels each side. */
function stepAt(rgb: Float32Array[], w: number, h: number, x: number, y: number, nx: number, ny: number, offset: number) {
  let step = 0;
  for (const plane of rgb) step += Math.abs(sample(plane, w, h, x + nx * offset, y + ny * offset) - sample(plane, w, h, x - nx * offset, y - ny * offset));
  return step / 3;
}

/**
 * The edge from a to b, placed exactly: along it, the point of clearest step within a few pixels either side, and a
 * straight line fitted through those points.
 */
function fitEdge(rgb: Float32Array[], w: number, h: number, a: Point, b: Point, reach: number): Line | null {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
  const found: { x: number; y: number; step: number }[] = [];
  const samples = Math.max(12, Math.min(120, Math.round(length / 2)));
  for (let i = 0; i < samples; i++) {
    const s = 0.08 + (0.84 * (i + 0.5)) / samples;
    const x0 = a.x + (b.x - a.x) * s, y0 = a.y + (b.y - a.y) * s;
    let best = { x: x0, y: y0, step: -1 };
    for (let d = -reach; d <= reach; d += 0.5) {
      const x = x0 + nx * d, y = y0 + ny * d;
      // Narrow for the exact place, times wide so that a brick joint (a narrow step only) can't pull the edge.
      const step = stepAt(rgb, w, h, x, y, nx, ny, 1.5) * stepAt(rgb, w, h, x, y, nx, ny, reach);
      if (step > best.step) best = { x, y, step };
    }
    if (best.step > STEP * STEP) found.push(best);
  }
  if (found.length < samples / 3) return null;
  // Fit, then leave out the points furthest from the line (a band of colour just inside the edge, something in
  // front of it) and fit again.
  let kept = found;
  let line = fitLine(kept);
  for (let round = 0; round < 3; round++) {
    const residual = (p: Point) => Math.abs(p.x * Math.cos(line.theta) + p.y * Math.sin(line.theta) - line.rho);
    kept = [...found].sort((p, q) => residual(p) - residual(q)).slice(0, Math.ceil(found.length * 0.7));
    line = fitLine(kept);
  }
  return line;
}

/** Total least squares: the line through the points' centre along their main direction. */
function fitLine(points: Point[]): Line {
  const mx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const my = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of points) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy) + Math.PI / 2;
  return { theta, rho: mx * Math.cos(theta) + my * Math.sin(theta), votes: points.length };
}

/** The corners where the four edges, each fitted exactly, meet. Keeps the rough corners if a fit fails. */
function refine(rgb: Float32Array[], w: number, h: number, quad: Corners, reach: number): Corners {
  const edges = [0, 1, 2, 3].map((i) => fitEdge(rgb, w, h, quad[i]!, quad[(i + 1) % 4]!, reach));
  if (edges.some((e) => !e)) return quad;
  // Corner i is where the edge arriving at it (i - 1) meets the edge leaving it (i).
  const corners = [0, 1, 2, 3].map((i) => intersect(edges[(i + 3) % 4]!, edges[i]!));
  if (corners.some((p) => !p || Math.hypot(p.x - quad[corners.indexOf(p)]!.x, p.y - quad[corners.indexOf(p)]!.y) > reach * 3)) return quad;
  return corners.map((p) => ({ x: Math.min(w, Math.max(0, p!.x)), y: Math.min(h, Math.max(0, p!.y)) })) as Corners;
}

/**
 * The painting's corners in `image`'s pixels (top left, top right, bottom right, bottom left), or null when no
 * four-sided shape stands out clearly enough to suggest.
 */
export function findCorners(image: PixelImage): CornerSuggestion | null {
  const { width: w, height: h } = image;
  if (w < 32 || h < 32) return null;
  const rgb = planes(image);
  // Wider than a brick joint or a cable once blurred, so those don't count as steps.
  const offset = Math.max(3, Math.round(Math.max(w, h) * 0.0125));
  const lines = houghLines(rgb, w, h, 160, offset);
  // Lines within 30° of level can be the painting's top and bottom; within 30° of upright, its sides. Each kind
  // gets its own strongest few, so that a wall of long level lines can't crowd out the painting's short sides.
  const across = lines.filter((l) => Math.abs(l.theta - 90 * DEG) <= 30 * DEG).slice(0, 20);
  const down = lines.filter((l) => l.theta <= 30 * DEG || l.theta >= 150 * DEG).slice(0, 20);
  const yAtCentre = (l: Line) => (l.rho - (w / 2) * Math.cos(l.theta)) / Math.sin(l.theta);
  const xAtCentre = (l: Line) => (l.rho - (h / 2) * Math.sin(l.theta)) / Math.cos(l.theta);
  const margin = 0.02 * Math.max(w, h);
  // The weakest edge decides: a painting has four clear edges, a shelf, a doorway or a band of colour rarely does.
  const rank = (score: { weakest: number; mean: number }) => score.weakest * 0.7 + score.mean * 0.3;

  // A quick look at every four-sided shape the lines make, then a careful one at the most promising.
  const quick: { quad: Corners; rank: number }[] = [];
  for (const top of across) {
    for (const bottom of across) {
      if (yAtCentre(bottom) - yAtCentre(top) < 0.15 * h) continue;
      for (const left of down) {
        for (const right of down) {
          if (xAtCentre(right) - xAtCentre(left) < 0.15 * w) continue;
          const points = [intersect(top, left), intersect(top, right), intersect(bottom, right), intersect(bottom, left)];
          if (points.some((p) => !p || p.x < -margin || p.y < -margin || p.x > w + margin || p.y > h + margin)) continue;
          const quad = points.map((p) => ({ x: Math.min(w, Math.max(0, p!.x)), y: Math.min(h, Math.max(0, p!.y)) })) as Corners;
          if (cornersProblem(quad, w, h) || area(quad) < 0.06 * w * h) continue;
          quick.push({ quad, rank: rank(quadScore(rgb, w, h, quad, offset, 16)) });
        }
      }
    }
  }
  quick.sort((a, b) => b.rank - a.rank);
  let best: { quad: Corners; weakest: number; mean: number } | null = null;
  for (const { quad } of quick.slice(0, 40)) {
    const score = quadScore(rgb, w, h, quad, offset);
    if (!best || rank(score) > rank(best)) best = { quad, weakest: score.weakest, mean: score.mean };
  }
  if (!best || best.weakest < MIN_CONFIDENCE) return null;
  // A narrow step finds the edge's exact place, now that the wide one has found which edge it is.
  const corners = refine(rgb, w, h, best.quad, offset);
  if (cornersProblem(corners, w, h)) return null;
  return { corners, confidence: best.weakest };
}
