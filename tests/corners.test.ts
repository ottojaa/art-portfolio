// Suggesting the painting's corners in an angled photo, and the painting's real shape from them.
import { describe, expect, it } from "vitest";
import type { Corners } from "@/lib/db/schema";
import { estimateAspect, shapeMismatch } from "@/lib/photos/aspect";
import { findCorners } from "@/lib/photos/find-corners";
import { cornersAspect } from "@/lib/photos/perspective";
import { cameraCorners, hang, painting, wall } from "./scene";

const W = 480;
const H = 360;
const farthest = (a: Corners, b: Corners) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i]!.x, p.y - b[i]!.y)));

describe("the painting's real shape", () => {
  it("is recovered from corners shot at an angle, where the edge lengths mislead", () => {
    for (const [aspect, yaw, pitch] of [
      [1.5, 35, 8],
      [1.2, -40, -10],
      [0.75, 28, 12],
      [2.2, -25, 5]
    ] as const) {
      const corners = cameraCorners(4032, 3024, aspect, yaw, pitch, 0.9);
      expect(Math.abs(estimateAspect(corners, 4032, 3024) / aspect - 1)).toBeLessThan(0.02);
      expect(Math.abs(cornersAspect(corners) / aspect - 1)).toBeGreaterThan(0.05);
    }
  });

  it("falls back to the edge lengths when the photo is taken straight on", () => {
    const corners = cameraCorners(4032, 3024, 1.5, 0, 0);
    expect(estimateAspect(corners, 4032, 3024)).toBeCloseTo(1.5, 3);
  });

  it("says how far it is from the size she typed", () => {
    const corners = cameraCorners(4032, 3024, 1.5, 35, 8, 0.9);
    expect(shapeMismatch(corners, 4032, 3024, 150, 100)).toBeLessThan(1.03);
    expect(shapeMismatch(corners, 4032, 3024, 100, 100)).toBeGreaterThan(1.4);
  });
});

describe("suggested corners", () => {
  const cases = [
    { kind: "brick", aspect: 1.5, yaw: 30, pitch: 6 },
    { kind: "brick", aspect: 1.25, yaw: -35, pitch: -8 },
    { kind: "plaster", aspect: 0.8, yaw: 25, pitch: 10 },
    { kind: "plaster", aspect: 2, yaw: -20, pitch: 4 }
  ] as const;
  for (const c of cases) {
    it(`find a painting on ${c.kind}, ${c.aspect}:1, turned ${c.yaw}°`, () => {
      const quad = cameraCorners(W, H, c.aspect, c.yaw, c.pitch, 0.9, c.aspect < 1 ? 0.4 : 0.6);
      const photo = hang(wall(W, H, c.kind, 7), painting(300, Math.round(300 / c.aspect)), quad);
      const found = findCorners({ ...photo, channels: 3 });
      expect(found).not.toBeNull();
      expect(farthest(found!.corners, quad)).toBeLessThan(0.01 * W);
    });
  }

  it("are not offered for a wall with no painting", () => {
    expect(findCorners({ ...wall(W, H, "brick", 3), channels: 3 })).toBeNull();
    expect(findCorners({ ...wall(W, H, "plaster", 4), channels: 3 })).toBeNull();
  });

  it("read a canvas's RGBA as well as RGB", () => {
    const quad = cameraCorners(W, H, 1.5, 30, 6, 0.9);
    const photo = hang(wall(W, H, "brick", 7), painting(300, 200), quad);
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let p = 0; p < W * H; p++) {
      rgba.set(photo.data.subarray(p * 3, p * 3 + 3), p * 4);
      rgba[p * 4 + 3] = 255;
    }
    const found = findCorners({ data: rgba, width: W, height: H, channels: 4 });
    expect(farthest(found!.corners, quad)).toBeLessThan(0.01 * W);
  });
});
