// The painting's real shape, worked out from its four corners in an angled photo.
import { describe, expect, it } from "vitest";
import { estimateAspect, shapeMismatch } from "@/lib/photos/aspect";
import { cornersAspect } from "@/lib/photos/perspective";
import { cameraCorners } from "./scene";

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

  it("is close for a painting leaning in one direction only, where the corners don't give away the camera's zoom", () => {
    for (const pitch of [-35, -20, 20, 35]) {
      const corners = cameraCorners(3024, 4032, 0.43, 0.4, pitch, 0.96, 0.3);
      expect(Math.abs(estimateAspect(corners, 3024, 4032) / 0.43 - 1)).toBeLessThan(0.1);
    }
  });

  it("says how far it is from the size she typed", () => {
    const corners = cameraCorners(4032, 3024, 1.5, 35, 8, 0.9);
    expect(shapeMismatch(corners, 4032, 3024, 150, 100)).toBeLessThan(1.03);
    expect(shapeMismatch(corners, 4032, 3024, 100, 100)).toBeGreaterThan(1.4);
  });
});
