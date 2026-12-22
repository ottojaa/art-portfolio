// The room's furniture, rendered once at true size with one camera and one light (public/room/LICENSE.md).
// Each picture is K pixels per centimetre; `origin` is the pixel where the prop's floor point (its centre, against
// the wall) lands, so a prop is placed by putting that pixel on the line where wall meets floor.

export const ROOM_PROPS = ["sohva", "nojatuoli", "tv", "lamppu", "kasvi", "poyta"] as const;
export type RoomProp = (typeof ROOM_PROPS)[number];

export const ROOM_SETS = ["olohuone", "tv", "lukunurkka", "tyhja"] as const;
export type RoomSet = (typeof ROOM_SETS)[number];

/** The props each set has. */
export const SET_PROPS: Record<RoomSet, readonly RoomProp[]> = {
  olohuone: ["sohva", "poyta", "kasvi"],
  tv: ["tv", "kasvi"],
  lukunurkka: ["nojatuoli", "lamppu", "poyta"],
  tyhja: []
};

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
  sohva: { file: "/room/sohva.webp", w: 1247, h: 568, K: 4, origin: { x: 554, y: 377 }, dims: { w: 212.2, h: 90.9, d: 90.8 } },
  nojatuoli: { file: "/room/nojatuoli.webp", w: 755, h: 622, K: 4, origin: { x: 302, y: 421 }, dims: { w: 82, h: 102.3, d: 98.7 } },
  tv: { file: "/room/tv.webp", w: 1124, h: 627, K: 4, origin: { x: 476, y: 506 }, dims: { w: 160, h: 124.2, d: 40.2 } },
  lamppu: { file: "/room/lamppu.webp", w: 922, h: 1184, K: 4, origin: { x: 461, y: 1062 }, dims: { w: 40.4, h: 165.2, d: 40.4 } },
  kasvi: { file: "/room/kasvi.webp", w: 747, h: 702, K: 4, origin: { x: 282, y: 549 }, dims: { w: 58.7, h: 135, d: 63.4 } },
  poyta: { file: "/room/poyta.webp", w: 554, h: 470, K: 4, origin: { x: 212, y: 342 }, dims: { w: 45, h: 81.7, d: 45 } }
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
