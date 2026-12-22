import { ROOM_PROPS, ROOM_SETS, SET_PROPS, sortProps, type RoomProp, type RoomSet } from "./props";
import { isRoomWall } from "./walls";

/**
 * The room as she sets it (for the site, or one work) and as a visitor changes it: a set, its props (null: the set's
 * own), and the wall. A visitor who picks props one by one leaves the set as it was and lists them.
 */
export interface RoomSettings {
  set: RoomSet;
  props: RoomProp[] | null;
  wall: string;
}

export const DEFAULT_ROOM: RoomSettings = { set: "olohuone", props: null, wall: "sivu" };

/** The props in the room, in a fixed order. */
export const propsOf = (room: RoomSettings): RoomProp[] => sortProps(room.props ?? SET_PROPS[room.set]);

/** The set whose props are exactly these, if any. */
export function setOf(props: readonly RoomProp[]): RoomSet | null {
  const key = sortProps(props).join();
  return ROOM_SETS.find((set) => sortProps(SET_PROPS[set]).join() === key) ?? null;
}

export const withSet = (room: RoomSettings, set: RoomSet): RoomSettings => ({ ...room, set, props: null });

export function toggleProp(room: RoomSettings, prop: RoomProp): RoomSettings {
  const now = propsOf(room);
  return { ...room, props: sortProps(now.includes(prop) ? now.filter((p) => p !== prop) : [...now, prop]) };
}

export const withWall = (room: RoomSettings, wall: string): RoomSettings => ({ ...room, wall });

/** A stored room read back: anything that doesn't fit is null, so the visitor simply starts from hers. */
export function parseRoom(value: unknown): RoomSettings | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!ROOM_SETS.includes(v.set as RoomSet) || !isRoomWall(v.wall)) return null;
  let props: RoomProp[] | null = null;
  if (Array.isArray(v.props)) {
    if (!v.props.every((p) => ROOM_PROPS.includes(p as RoomProp))) return null;
    props = sortProps(v.props as RoomProp[]);
  } else if (v.props !== null && v.props !== undefined) return null;
  return { set: v.set as RoomSet, props, wall: v.wall };
}
