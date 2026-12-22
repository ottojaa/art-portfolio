// What a visitor changes in the room lasts for the visit (sessionStorage) and never changes hers.
import { parseRoom, type RoomSettings } from "@/lib/room/settings";

const ROOM_KEY = "huone";
const TURNED_KEY = "huone.kaannetyt";

function read(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be off (private mode, full): the choice then lasts until the page is left.
  }
}

/** The visitor's own room for this visit, one for every work, or null for hers. */
export const visitorRoom = (): RoomSettings | null => parseRoom(read(ROOM_KEY));
export const saveVisitorRoom = (room: RoomSettings | null) => write(ROOM_KEY, room);

const turnedIds = (): string[] => {
  const v = read(TURNED_KEY);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
export const isTurned = (id: string) => turnedIds().includes(id);
export function saveTurned(id: string, turned: boolean) {
  const rest = turnedIds().filter((x) => x !== id);
  write(TURNED_KEY, turned ? [...rest, id] : rest);
}
