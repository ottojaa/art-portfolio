"use client";

import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { t } from "@/lib/labels";
import { dimsText, sizeText } from "@/lib/room/format";
import { fitRoom, layout, propOnStage, type Box, type FittedRoom } from "@/lib/room/layout";
import { COS, FLOOR_TILE_CM, PROPS, ROOM_PROPS, ROOM_SETS, SIN, SKIRTING_CM, WALL_TILE_CM, type RoomProp } from "@/lib/room/props";
import { propsOf, setOf, toggleProp, withSet, withWall, type RoomSettings } from "@/lib/room/settings";
import { HOME_WALLS, WALLS } from "@/lib/documents/content";
import { isCustomWall, tone, wallHex } from "@/lib/room/walls";
import { TurnIcon, WallIcon } from "./icons";
import type { RoomSlotProps } from "./room-slot";
import styles from "./room.module.css";
import { isTurned, saveTurned, saveVisitorRoom, visitorRoom } from "./visit";

const OwnWall = lazy(() => import("./own-wall"));
const loadOwnWall = () => void import("./own-wall");

const px = (n: number) => `${n.toFixed(2)}px`;
const boxStyle = (b: Box): CSSProperties => ({ left: px(b.left), top: px(b.top), width: px(b.width), height: px(b.height) });

/** The room with its controls. Loaded by RoomSlot when it comes near the screen. */
export default function Room({ artwork, painting, settings, pageWall }: RoomSlotProps) {
  const [visitor, setVisitor] = useState<RoomSettings | null>(visitorRoom);
  const [turned, setTurned] = useState(() => artwork.turnable && isTurned(artwork.id));
  const [stage, setStage] = useState<{ w: number; vh: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [ownOpen, setOwnOpen] = useState(false);
  // Props that were on keep their last place while they fade out.
  const [ghosts, setGhosts] = useState<Partial<Record<RoomProp, Box>>>({});
  const stageRef = useRef<HTMLDivElement>(null);

  const room = visitor ?? settings;
  const on = propsOf(room);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    // The window's height is read only when the stage's width changes, so the stage doesn't jump while a phone's
    // address bar comes and goes.
    const measure = () => setStage((s) => (s && s.w === el.clientWidth ? s : { w: el.clientWidth, vh: window.innerHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Until the first layout is on screen nothing moves; after it, every change glides.
  useEffect(() => {
    if (!stage || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [stage, ready]);

  const fit: FittedRoom | null = stage ? fitRoom(layout(artwork.outerCm, on, turned), stage.w, stage.vh) : null;

  const change = (next: RoomSettings) => {
    if (fit) {
      const leaving = fit.items.filter((i) => !propsOf(next).includes(i.key));
      if (leaving.length) setGhosts((g) => ({ ...g, ...Object.fromEntries(leaving.map((i) => [i.key, propOnStage({ ...fit, offsetX: 0 }, i)])) }));
    }
    setVisitor(next);
    saveVisitorRoom(next);
  };
  const reset = () => {
    setVisitor(null);
    saveVisitorRoom(null);
  };
  const turn = () => {
    setTurned(!turned);
    saveTurned(artwork.id, !turned);
  };

  const wall = wallHex(room.wall, pageWall);
  const custom = isCustomWall(room.wall);
  const currentSet = setOf(on);
  const size = sizeText(artwork.outerCm);
  const outer = artwork.outerCm;
  const propNames = on.map((p) => t.room.propNames[p].toLowerCase()).join(", ");

  let scene: CSSProperties | undefined;
  let art: Box | null = null;
  if (fit) {
    const s = fit.scale;
    scene = {
      width: px(fit.W * s),
      height: px(fit.stageHeight),
      marginLeft: fit.offsetX ? px(fit.offsetX) : undefined,
      ["--s" as string]: s,
      ["--base" as string]: px(fit.base * s),
      ["--rw" as string]: wall,
      ["--wall-tile" as string]: px(WALL_TILE_CM * s),
      ["--floor-w" as string]: px(FLOOR_TILE_CM * s),
      ["--floor-h" as string]: px(FLOOR_TILE_CM * SIN * s),
      ["--skirt" as string]: px(SKIRTING_CM * COS * s),
      ["--d" as string]: artwork.framed ? 2.5 : 3.5
    };
    // The painting's box at full height, its lower edge at its hanging height; CSS squashes it by the camera's angle
    // about that edge, as everything on the wall is (lib/room/layout.ts, artOnStage).
    const a = fit.art;
    art = { left: (a.cx - a.w / 2) * s, top: (fit.base - a.bottom * COS - a.h) * s, width: a.w * s, height: a.h * s };
  }

  return (
    <div className={styles.room} data-ready={ready || undefined} data-tone={tone(pageWall)} style={{ ["--page-wall" as string]: pageWall }}>
      <div
        ref={stageRef}
        className={styles.stage}
        role="img"
        aria-label={t.room.stageLabel(artwork.title, propNames, size)}
        style={fit ? { height: px(fit.stageHeight) } : undefined}
      >
        {fit && art ? (
          <div className={styles.scene} style={scene} data-tone={tone(wall)}>
            <div className={styles.wall}>
              <i className={styles.tex} />
              <i className={styles.light} />
            </div>
            <div className={styles.floor}>
              <i className={styles.light} />
            </div>
            <div className={styles.skirt} />
            <div className={styles.art} style={{ ...boxStyle(art), ["--sy" as string]: COS.toFixed(4) }}>
              <div
                className={styles.pic}
                style={{
                  width: px(outer.w * fit.scale),
                  height: px(outer.h * fit.scale),
                  transform: `translate(-50%, -50%) rotate(${turned ? 90 : 0}deg)`
                }}
              >
                {painting}
              </div>
            </div>
            {ROOM_PROPS.map((key) => {
              const item = fit.items.find((i) => i.key === key);
              const box = item ? propOnStage({ ...fit, offsetX: 0 }, item) : ghosts[key];
              if (!box) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element -- a fixed small WebP drawn at a computed size
                <img
                  key={key}
                  className={styles.prop}
                  data-on={item ? "" : undefined}
                  src={PROPS[key].file}
                  alt=""
                  decoding="async"
                  style={{ ...boxStyle(box), zIndex: Math.round(PROPS[key].dims.d) }}
                />
              );
            })}
          </div>
        ) : null}
      </div>

      <div className={styles.controls}>
        <div className={styles.row}>
          <span className={styles.key} id={`${artwork.id}-set`}>{t.room.set}</span>
          <div className={styles.seg} role="group" aria-labelledby={`${artwork.id}-set`}>
            {ROOM_SETS.map((set) => (
              <button key={set} type="button" aria-pressed={currentSet === set} onClick={() => change(withSet(room, set))}>
                {t.room.sets[set]}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.row}>
          <span className={styles.key} id={`${artwork.id}-props`}>{t.room.props}</span>
          <div className={styles.chips} role="group" aria-labelledby={`${artwork.id}-props`}>
            {ROOM_PROPS.map((p) => (
              <button key={p} type="button" aria-pressed={on.includes(p)} onClick={() => change(toggleProp(room, p))}>
                {t.room.propNames[p]}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.row}>
          <span className={styles.key} id={`${artwork.id}-wall`}>{t.room.wall}</span>
          <div className={styles.swatches} role="group" aria-labelledby={`${artwork.id}-wall`}>
            <Swatch value="sivu" hex={pageWall} room={room} onPick={(w) => change(withWall(room, w))} page />
            {(Object.keys(WALLS) as (keyof typeof WALLS)[]).map((k) => (
              <Swatch key={k} value={k} hex={WALLS[k]} room={room} onPick={(w) => change(withWall(room, w))} />
            ))}
            <span className={styles.divider} aria-hidden="true" />
            {(Object.keys(HOME_WALLS) as (keyof typeof HOME_WALLS)[]).map((k) => (
              <Swatch key={k} value={k} hex={HOME_WALLS[k]} room={room} onPick={(w) => change(withWall(room, w))} />
            ))}
            <label className={styles.pick} data-on={custom || undefined} title={t.room.customWall}>
              <input
                type="color"
                value={custom ? room.wall : "#d9d2c4"}
                aria-label={t.room.customWall}
                onChange={(e) => change(withWall(room, e.target.value))}
              />
              <span />
            </label>
          </div>
          <span className={styles.wallName} aria-live="polite">
            {custom ? t.room.customWall : t.room.walls[room.wall as keyof typeof t.room.walls] ?? t.room.walls.sivu}
          </span>
        </div>
        <div className={`${styles.row} ${styles.actions}`}>
          {artwork.turnable ? (
            <button type="button" className={styles.btn} aria-pressed={turned} onClick={turn}>
              <TurnIcon />
              {t.room.turn}
            </button>
          ) : null}
          <button
            type="button"
            className={`${styles.btn} ${styles.own}`}
            onPointerEnter={loadOwnWall}
            onFocus={loadOwnWall}
            onClick={() => setOwnOpen(true)}
          >
            <WallIcon />
            {t.room.ownWall}
          </button>
          {visitor ? (
            <button type="button" className={styles.reset} onClick={reset}>
              {t.room.reset}
            </button>
          ) : null}
        </div>
      </div>

      <details className={styles.dims}>
        <summary>{t.room.dimsTitle}</summary>
        <p>{t.room.dimsNote}</p>
        <ul>
          {ROOM_PROPS.map((p) => (
            <li key={p}>
              <span>{t.room.propNames[p]}</span> {dimsText(PROPS[p].dims)}
            </li>
          ))}
        </ul>
      </details>

      {ownOpen ? (
        <Suspense fallback={null}>
          <OwnWall artwork={artwork} painting={painting} turned={turned} onClose={() => setOwnOpen(false)} />
        </Suspense>
      ) : null}
    </div>
  );
}

function Swatch({ value, hex, room, onPick, page }: { value: string; hex: string; room: RoomSettings; onPick: (wall: string) => void; page?: boolean }) {
  const name = t.room.walls[value as keyof typeof t.room.walls];
  return (
    <button
      type="button"
      className={styles.swatch}
      data-page={page || undefined}
      style={{ ["--c" as string]: hex }}
      aria-pressed={room.wall === value}
      aria-label={name}
      title={name}
      onClick={() => onPick(value)}
    />
  );
}
