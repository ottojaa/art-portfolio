"use client";

// The room on the artwork page, as she sets it for the whole site or for one work: the set, its furniture and the
// wall. The same helpers as the visitor's own controls on the artwork page (lib/room/settings.ts), so a set, a
// piece of furniture or a wall means the same thing in both places.
import { useId } from "react";
import { HOME_WALLS, ROOM_PROPS, ROOM_SETS, WALLS, WALL_KEYS, type RoomSettings } from "@/lib/documents/content";
import { t, te } from "@/lib/labels";
import { isCustomWall } from "@/lib/room/walls";
import { propsOf, toggleProp, withSet, withWall } from "@/lib/room/settings";
import { Swatches, type Swatch } from "./controls";
import styles from "./builder.module.css";

const l = te.look;
const r = t.room;

const wallOptions = (pageWall: string | null): Swatch[] => [
  { value: "sivu", name: r.walls.sivu, hex: pageWall },
  ...WALL_KEYS.map((k) => ({ value: k, name: r.walls[k], hex: WALLS[k] })),
  ...(Object.keys(HOME_WALLS) as (keyof typeof HOME_WALLS)[]).map((k) => ({ value: k, name: r.walls[k], hex: HOME_WALLS[k] }))
];

/** `onChange` gets a name for the step (for undo) and the new room. */
export function RoomControls({ room, onChange, pageWall = null }: { room: RoomSettings; onChange: (label: string, room: RoomSettings, group?: string) => void; pageWall?: string | null }) {
  const setName = useId();
  const custom = isCustomWall(room.wall);
  const props = propsOf(room);
  return (
    <>
      <fieldset className={styles.control}>
        <legend className={styles.label}>
          {l.roomSet}
          <span className={styles.value}>{r.sets[room.set]}</span>
        </legend>
        <div className={styles.pillRow}>
          {ROOM_SETS.map((set) => (
            <label key={set} className={styles.pillOption}>
              <input type="radio" name={setName} checked={room.set === set && room.props === null} onChange={() => onChange(l.roomSet, withSet(room, set))} />
              <span>{r.sets[set]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className={styles.control}>
        <legend className={styles.label}>
          {l.roomProps}
          {room.props !== null ? <span className={styles.value}>{l.ownProps}</span> : null}
        </legend>
        <div className={styles.pillRow}>
          {ROOM_PROPS.map((prop) => (
            <label key={prop} className={styles.pillOption}>
              <input type="checkbox" checked={props.includes(prop)} onChange={() => onChange(l.roomProps, toggleProp(room, prop))} />
              <span>{r.propNames[prop]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Swatches label={l.roomWall} value={custom ? "" : room.wall} options={wallOptions(pageWall)} note={l.roomWallHint} onChange={(wall) => onChange(l.roomWall, withWall(room, wall))} />
      <label className={styles.customColour}>
        <input type="color" value={custom ? room.wall : "#d8c9b1"} onChange={(event) => onChange(l.roomWall, withWall(room, event.target.value.toLowerCase()), "room.custom")} aria-label={l.customWallLabel} />
        <span>
          {l.customWall}
          {custom ? <span className={styles.value}>{room.wall}</span> : null}
        </span>
      </label>
    </>
  );
}
