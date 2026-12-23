// The room's furniture, rendered once at true size with one camera and one light (public/room/LICENSE.md).
// Each picture is K pixels per centimetre; `origin` is the pixel where the prop's floor point (its centre, against
// the wall) lands, so a prop is placed by putting that pixel on the line where wall meets floor.

import { ROOM_PROPS, ROOM_SET_PROPS, ROOM_SETS, type RoomProp } from "@/lib/documents/content";

// The sets and props are the site settings' own (lib/documents/content.ts); this file adds their pictures.
export { ROOM_PROPS, ROOM_SET_PROPS, ROOM_SETS, type RoomProp };
export type RoomSet = (typeof ROOM_SETS)[number];

export interface PropImage {
  file: string;
  /** The picture's size in pixels. */
  w: number;
  h: number;
  /** Pixels per centimetre. */
  K: number;
  origin: { x: number; y: number };
  /** The prop itself in cm: width, height, depth. */
  dims: { w: number; h: number; d: number };
}

export const PROPS: Record<RoomProp, PropImage> = {
  sohva: { file: "/room/sohva.webp", w: 1583, h: 709, K: 5, origin: { x: 705, y: 471 }, dims: { w: 217.6, h: 90.8, d: 94.1 } },
  nojatuoli: { file: "/room/nojatuoli.webp", w: 942, h: 778, K: 5, origin: { x: 377, y: 526 }, dims: { w: 82, h: 102.3, d: 98.7 } },
  tv: { file: "/room/tv.webp", w: 1400, h: 780, K: 5, origin: { x: 593, y: 628 }, dims: { w: 160, h: 123.2, d: 40 } },
  lamppu: { file: "/room/lamppu.webp", w: 1152, h: 1478, K: 5, origin: { x: 576, y: 1326 }, dims: { w: 40.3, h: 165.1, d: 40.3 } },
  kasvi: { file: "/room/kasvi.webp", w: 921, h: 880, K: 5, origin: { x: 346, y: 685 }, dims: { w: 56.5, h: 135, d: 65.5 } },
  poyta: { file: "/room/poyta.webp", w: 690, h: 585, K: 5, origin: { x: 264, y: 425 }, dims: { w: 45, h: 81.4, d: 45 } }
};

/** The camera looks at the wall from this many degrees above. */
export const PITCH_DEG = 14;
export const COS = Math.cos((PITCH_DEG * Math.PI) / 180);
export const SIN = Math.sin((PITCH_DEG * Math.PI) / 180);
/** The plaster relief repeats every this many cm, the floor boards every this many. */
export const WALL_TILE_CM = 200;
export const FLOOR_TILE_CM = 170;
/** The skirting board's height in cm. */
export const SKIRTING_CM = 8;

/** Props in a fixed order, so a set's list compares equal however it was built. */
export const sortProps = (props: Iterable<RoomProp>): RoomProp[] =>
  [...new Set(props)].sort((a, b) => ROOM_PROPS.indexOf(a) - ROOM_PROPS.indexOf(b));
