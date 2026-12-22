import type { Point } from "./own-wall";

/**
 * The own-wall view's example photo (CC0, public/room/LICENSE.md), 1400 × 1050, with what is known about it: a
 * two-gang socket frame about 15 cm wide for the scale line, and where the painting starts (its centre about 150 cm
 * above the floor).
 */
export const DEMO_PHOTO = {
  src: "/room/esimerkkiseina.jpg",
  w: 1400,
  h: 1050,
  ref: { a: [667, 646] as Point, b: [742, 646] as Point, cm: 15 },
  place: [760, 300] as Point
};
