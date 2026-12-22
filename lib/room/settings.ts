// The room as she sets it (for the site, or one work) and as a visitor changes it. The shape and its defaults are the
// site settings' own schema (lib/documents/content.ts, `roomSettings`): a set, its props (null: the set's own), and
// the wall. A visitor who picks props one by one leaves the set as it was and lists them.
import { roomSettings, type RoomSettings } from "@/lib/documents/content";
import { ROOM_SET_PROPS, ROOM_SETS, sortProps, type RoomProp, type RoomSet } from "./props";

export type { RoomSettings };

export const DEFAULT_ROOM: RoomSettings = roomSettings.parse({});

/** The room a work shows: its own, if she gave it one, else the site's. */
export const roomFor = (site: RoomSettings, own: RoomSettings | null): RoomSettings => own ?? site;

/** The props in the room, in a fixed order. */
export const propsOf = (room: RoomSettings): RoomProp[] => sortProps(room.props ?? ROOM_SET_PROPS[room.set]);

/** The set whose props are exactly these, if any. */
export function setOf(props: readonly RoomProp[]): RoomSet | null {
  const key = sortProps(props).join();
  return ROOM_SETS.find((set) => sortProps(ROOM_SET_PROPS[set]).join() === key) ?? null;
}

export const withSet = (room: RoomSettings, set: RoomSet): RoomSettings => ({ ...room, set, props: null });

export function toggleProp(room: RoomSettings, prop: RoomProp): RoomSettings {
  const now = propsOf(room);
  return { ...room, props: sortProps(now.includes(prop) ? now.filter((p) => p !== prop) : [...now, prop]) };
}

export const withWall = (room: RoomSettings, wall: string): RoomSettings => ({ ...room, wall });

/**
 * A stored room read back with the settings' schema: a field that doesn't fit falls back to its default on its own.
 * Nothing stored is null, so the visitor simply starts from hers.
 */
export function parseRoom(value: unknown): RoomSettings | null {
  if (!value || typeof value !== "object") return null;
  const room = roomSettings.parse(value);
  return { ...room, props: room.props ? sortProps(room.props) : null };
}
