// Where everything in the room goes, in centimetres, and how the room is fitted to the stage.
//
// The wall is the plane z = 0 and the floor y = 0; one oblique camera looks at both from 14° above (the props were
// rendered with the same camera). A point at height y and distance z from the wall lands y·cos 14° above and z·sin 14°
// below the line where wall meets floor. Everything keeps its true size; one scale fits the room to the screen.
import { COS, PROPS, SIN, type RoomProp } from "./props";

export interface Size {
  w: number;
  h: number;
}

export interface Placed {
  key: RoomProp;
  /** The prop's centre along the wall, cm from the room's left end. */
  cx: number;
}

export interface ArtPlace {
  cx: number;
  /** The painting's lower edge above the floor, cm. */
  bottom: number;
  /** As it hangs (turned: width and height swapped). */
  w: number;
  h: number;
  /** Hangs over the sofa or armchair, rather than on its own stretch of wall. */
  over: boolean;
}

export interface RoomLayout {
  /** The room's width along the wall, cm. */
  W: number;
  /** The wall's height shown, cm. */
  top: number;
  /** The floor's depth shown, cm. */
  floor: number;
  /** The scene's height on screen, cm: the wall squashed by the camera plus the floor seen from above. */
  Hs: number;
  /** Where wall meets floor, on screen, cm from the top. */
  base: number;
  items: Placed[];
  art: ArtPlace;
  anchor: RoomProp | null;
}

/** The painting's centre hangs at this height, unless it hangs over furniture. */
export const CENTRE_CM = 150;
/** The painting's top never goes above this, if it can help it. */
export const CEILING_CM = 250;
/** Over a sofa or armchair, the painting's lower edge is this far above its back. */
export const OVER_BACK_CM = 20;
/** A painting hangs over a sofa or armchair only when it is at most this much wider than it. */
export const OVER_WIDER_CM = 60;
const GAP = 20;
const SIDE = 45;
const CLEAR = 20;
const MIN_ROOM = 320;
// Neighbours stand as a stylist would set them: the side table close to the arm, the plant's leaves and the lamp's
// shade just behind it. Any other pair keeps GAP.
const PAIR: Partial<Record<string, number>> = {
  "kasvi|sohva": -4,
  "kasvi|nojatuoli": -2,
  "kasvi|lamppu": 8,
  "lamppu|sohva": -6,
  "lamppu|nojatuoli": -8,
  "sohva|poyta": 5,
  "nojatuoli|poyta": 5,
  "poyta|nojatuoli": 30
};

interface Zone {
  key: RoomProp | null;
  w: number;
  art?: boolean;
}

/**
 * Left to right: plant, lamp, the anchor (sofa or chair) with the painting above it, side table, a second chair, TV.
 * The painting gets its own stretch of wall, never behind the TV or the lamp: either above the sofa or chair (its
 * lower edge 20 cm above the back) or, when it is too tall or too wide for that or nothing is there, on free wall of
 * its own. A prop that reaches up past the painting's lower edge keeps 20 cm clear of its side.
 */
export function layout(outer: Size, props: readonly RoomProp[], turned: boolean): RoomLayout {
  const pw = turned ? outer.h : outer.w;
  const ph = turned ? outer.w : outer.h;
  const on = new Set(props);
  const anchor: RoomProp | null = on.has("sohva") ? "sohva" : on.has("nojatuoli") ? "nojatuoli" : null;
  const anchorTop = anchor ? PROPS[anchor].dims.h : 0;
  const over =
    !!anchor && anchorTop + OVER_BACK_CM + ph <= CEILING_CM && pw <= PROPS[anchor].dims.w + OVER_WIDER_CM;
  const minBottom = over ? anchorTop + OVER_BACK_CM : 40;
  let bottom = Math.max(CENTRE_CM - ph / 2, minBottom);
  if (bottom + ph > CEILING_CM) bottom = Math.max(minBottom, CEILING_CM - ph);

  const zones: Zone[] = [];
  const add = (key: RoomProp | null, art = false) => zones.push({ key, w: key ? PROPS[key].dims.w : pw + 60, art });
  if (on.has("kasvi")) add("kasvi");
  if (on.has("lamppu")) add("lamppu");
  if (anchor) add(anchor, over);
  if (on.has("poyta")) add("poyta");
  if (anchor === "sohva" && on.has("nojatuoli")) add("nojatuoli");
  if (!over) add(null, true);
  if (on.has("tv")) add("tv");

  const gap = (a: Zone, b: Zone) => {
    let g = (a.key && b.key ? PAIR[`${a.key}|${b.key}`] : undefined) ?? GAP;
    for (const [z, n] of [[a, b], [b, a]] as const) {
      if (z.art && z.key && n.key && PROPS[n.key].dims.h > bottom - 8) g = Math.max(g, (pw - z.w) / 2 + CLEAR);
    }
    return g;
  };

  const items: Placed[] = [];
  let art: ArtPlace = { cx: 0, bottom, w: pw, h: ph, over };
  let x = 0;
  let lo = Infinity;
  let hi = -Infinity;
  zones.forEach((z, i) => {
    if (i) x += gap(zones[i - 1]!, z);
    const cx = x + z.w / 2;
    if (z.key) items.push({ key: z.key, cx });
    if (z.art) art = { ...art, cx };
    lo = Math.min(lo, x, z.art ? cx - pw / 2 : x);
    hi = Math.max(hi, x + z.w, z.art ? cx + pw / 2 : x);
    x += z.w;
  });

  const content = hi - lo + SIDE * 2;
  const shift = SIDE - lo + Math.max(0, (MIN_ROOM - content) / 2);
  const W = Math.max(content, MIN_ROOM);
  const placed = items.map((i) => ({ ...i, cx: i.cx + shift }));
  art = { ...art, cx: art.cx + shift };

  const tallest = Math.max(0, ...placed.map((i) => PROPS[i.key].dims.h));
  const deepest = Math.max(0, ...placed.map((i) => PROPS[i.key].dims.d));
  const artTop = art.bottom + art.h;
  // At most 260 cm of wall, unless a very tall painting needs more: it always shows whole, with some wall above.
  const top = Math.max(Math.min(260, Math.max(210, artTop + 35, tallest + 30)), artTop + 10);
  const floor = Math.max(70, deepest + 28);
  return { W, top, floor, Hs: top * COS + floor * SIN, base: top * COS, items: placed, art, anchor };
}

/** The stage's height in px for a stage this wide in a window this tall. It stays the same whatever the set. */
export const stageHeight = (stageWidth: number, viewportHeight: number) =>
  Math.round(Math.min(viewportHeight * 0.74, 720, stageWidth * (stageWidth < 700 ? 0.82 : 0.52)));

/** Below this stage width the room may be cropped at the sides like a photo. */
export const PHONE_STAGE = 700;

export interface FittedRoom extends RoomLayout {
  /** px per cm. */
  scale: number;
  stageWidth: number;
  stageHeight: number;
  /** The scene's left edge relative to the stage, px (negative when the room is wider than the stage). */
  offsetX: number;
}

/**
 * The room fitted to the stage. The stage keeps one height whatever the set, so the page never jumps while a visitor
 * plays with it; the room is fitted inside, and any space left over is more wall, to both sides or above. On a phone
 * the room may be cropped at the sides (centred on the painting, never past the room's ends), so a wide room fills
 * the stage instead of leaving a tall empty wall above it; the painting is always whole, and every prop keeps a
 * little more than its inner half in view.
 */
export function fitRoom(L: RoomLayout, stageWidth: number, viewportHeight: number): FittedRoom {
  const cw = stageWidth;
  const Hst = stageHeight(cw, viewportHeight);
  const reach = L.items.reduce((m, i) => Math.max(m, Math.abs(i.cx - L.art.cx) + PROPS[i.key].dims.w * 0.05), 0);
  const need = cw < PHONE_STAGE ? Math.min(L.W, Math.max(L.art.w + 60, L.W * 0.72, 2 * reach)) : L.W;
  const s = Math.min(cw / need, Hst / L.Hs);
  const extra = Math.max(0, cw / s - L.W);
  const up = Math.max(0, Hst / s - L.Hs);
  const W = L.W + extra;
  const items = L.items.map((i) => ({ ...i, cx: i.cx + extra / 2 }));
  const art = { ...L.art, cx: L.art.cx + extra / 2 };
  const overflow = W * s - cw;
  const offsetX = overflow > 0.5 ? Math.min(0, Math.max(-overflow, cw / 2 - art.cx * s)) : 0;
  return {
    ...L,
    W,
    items,
    art,
    top: L.top + up / COS,
    base: L.base + up,
    Hs: L.Hs + up,
    scale: s,
    stageWidth: cw,
    stageHeight: Hst,
    offsetX
  };
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The painting's box on the stage in px, as it is seen: drawn at full size, then squashed by cos 14° about its lower
 * edge like everything on the wall.
 */
export function artOnStage(F: FittedRoom): Box {
  const a = F.art, s = F.scale;
  const bottom = (F.base - a.bottom * COS) * s;
  const height = a.h * COS * s;
  return { left: F.offsetX + (a.cx - a.w / 2) * s, top: bottom - height, width: a.w * s, height };
}

/** A prop's picture on the stage in px: its floor point on the line where wall meets floor. */
export function propOnStage(F: FittedRoom, item: Placed): Box {
  const p = PROPS[item.key], s = F.scale;
  return {
    left: F.offsetX + (item.cx - p.origin.x / p.K) * s,
    top: (F.base - p.origin.y / p.K) * s,
    width: (p.w / p.K) * s,
    height: (p.h / p.K) * s
  };
}

/**
 * The `sizes` attribute for the painting in the room: at most the share of the stage it can take. The room is at least
 * 90 cm wider than the painting, or 60 cm on a phone, where it may be cropped; turned, its height is its width.
 */
export function roomPictureSizes(outer: Size): string {
  const w = Math.max(outer.w, outer.h);
  const share = (extra: number, of: number) => Math.ceil((of * 100 * w) / (w + extra));
  return `(max-width: 760px) ${share(60, 1)}vw, ${share(90, 0.9)}vw`;
}
