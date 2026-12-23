"use client";

// "Kokeile omalla seinällä": the painting at true size on a photo of the visitor's own wall. The photo is opened in
// the browser and drawn into a canvas; it is never sent anywhere or stored, and it is gone when the view closes.

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from "react";
import { createPortal } from "react-dom";
import { t } from "@/lib/labels";
import { DEMO_PHOTO } from "@/lib/room/demo-photo";
import { sizeText } from "@/lib/room/format";
import type { Size } from "@/lib/room/layout";
import {
  centroid,
  clampPoint,
  clampView,
  homography,
  inQuad,
  initialView,
  isHeic,
  maxScale,
  moveQuadWithin,
  paintingPixels,
  photoWhite,
  guessPixelsPerCm,
  pixelsPerCm,
  rectQuad,
  scaleQuad,
  wallLight,
  workingSize,
  zoomView,
  type PhotoView,
  type Point,
  type Quad,
  type Samples,
  type WallLight
} from "@/lib/room/own-wall";
import { CloseIcon, MinusIcon, PlusIcon, TurnIcon, WallIcon } from "./icons";
import type { RoomArtwork } from "./room-slot";
import styles from "./own-wall.module.css";

type Step = "place" | "scale" | "angle";
const STEPS: Step[] = ["place", "scale", "angle"];
type Handle = "a" | "b" | 0 | 1 | 2 | 3;

interface Scene {
  photo: Size;
  a: Point;
  b: Point;
  cm: number | null;
  /** Pixels per cm until a length is typed (guessPixelsPerCm). */
  guess: number;
  quad: Quad;
  /** The corners were moved by hand. */
  angled: boolean;
  turned: boolean;
}

type Drag =
  | { kind: "handle"; handle: Handle }
  | { kind: "art"; from: Point; quad: Quad }
  | { kind: "pan"; from: Point; view: PhotoView }
  | { kind: "pinch"; dist: number; mid: Point; view: PhotoView };

/** What the controls will take of the stage's height once a photo is open, in px: the first view is worked out before. */
const BAR = { phone: 270, wide: 205 };

const NO_LIGHT: WallLight = { brightness: 1, tint: [1, 1, 1] };
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const dist = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);

interface Props {
  artwork: RoomArtwork;
  painting: ReactNode;
  turned: boolean;
  onClose: () => void;
}

export default function OwnWall({ artwork, painting, turned: turnedInRoom, onClose }: Props) {
  const ids = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samplesRef = useRef<{ s: Samples; white: number } | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const drag = useRef<Drag | null>(null);
  const loadToken = useRef(0);

  const [status, setStatus] = useState<"start" | "opening" | "photo">("start");
  const [error, setError] = useState<string | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [view, setView] = useState<PhotoView | null>(null);
  const [stage, setStage] = useState<Size | null>(null);
  const [step, setStep] = useState<Step>("place");
  const cmRef = useRef<HTMLInputElement>(null);
  const [cmText, setCmText] = useState("");
  const [light, setLight] = useState<WallLight>(NO_LIGHT);
  const [userBrightness, setUserBrightness] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  /** An end of the measuring line is being dragged: the painting lets the wall show through. */
  const [measuring, setMeasuring] = useState(false);

  const outer = artwork.outerCm;
  const ppcOf = (s: Pick<Scene, "a" | "b" | "cm" | "guess">) => pixelsPerCm(s.a, s.b, s.cm, s.guess);

  /* ---------- opening and closing ---------- */
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    d.showModal();
    if (!reducedMotion()) {
      d.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" });
    }
  }, []);

  // The photo goes with the view: the canvas is emptied, and nothing of it is kept.
  const forget = useCallback(() => {
    loadToken.current++;
    const c = canvasRef.current;
    if (c) {
      c.width = 0;
      c.height = 0;
    }
    samplesRef.current = null;
  }, []);

  const close = useCallback(() => {
    const d = dialogRef.current;
    if (!d?.open) return;
    const finish = () => {
      forget();
      d.close();
      onClose();
    };
    if (reducedMotion()) return finish();
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).onfinish = finish;
  }, [forget, onClose]);

  useEffect(() => forget, [forget]);

  /* ---------- the photo ---------- */
  const sampleLight = useCallback((quad: Quad) => {
    const sm = samplesRef.current;
    setLight((sm && wallLight(sm.s, sm.white, quad)) ?? NO_LIGHT);
  }, []);

  const showPhoto = useCallback(
    (img: HTMLImageElement, demo: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) throw new Error("no canvas");
      // The browser has already turned the photo by its EXIF orientation; draw it once at a working size.
      const size = workingSize({ w: img.naturalWidth, h: img.naturalHeight });
      canvas.width = size.w;
      canvas.height = size.h;
      const g = canvas.getContext("2d");
      if (!g) throw new Error("no 2d context");
      g.drawImage(img, 0, 0, size.w, size.h);
      // A small copy of the pixels for matching the light.
      samplesRef.current = null;
      try {
        const k = Math.min(1, 360 / Math.max(size.w, size.h));
        const small = document.createElement("canvas");
        small.width = Math.max(1, Math.round(size.w * k));
        small.height = Math.max(1, Math.round(size.h * k));
        const sg = small.getContext("2d", { willReadFrequently: true });
        if (sg) {
          sg.drawImage(canvas, 0, 0, small.width, small.height);
          const s: Samples = { data: sg.getImageData(0, 0, small.width, small.height).data, w: small.width, h: small.height, k };
          samplesRef.current = { s, white: photoWhite(s) };
        }
      } catch {
        // Without samples the painting simply keeps its own brightness.
      }
      const u = size.w / (demo ? DEMO_PHOTO.w : size.w);
      const cm = demo ? DEMO_PHOTO.ref.cm : null;
      const centre: Point = demo ? [DEMO_PHOTO.place[0] * u, DEMO_PHOTO.place[1] * u] : [size.w * 0.5, size.h * 0.4];
      // the guess keeps the painting to half of what the first view shows, so the wall can be measured
      const el = stageRef.current;
      const bar = status === "photo" ? 0 : el && el.clientWidth <= 760 ? BAR.phone : BAR.wide;
      const room = el && el.clientWidth && el.clientHeight > bar ? { w: el.clientWidth, h: el.clientHeight - bar } : null;
      const view1 = room ? initialView(size, room, centre) : null;
      const first = view1?.scale ?? 0;
      // the measuring line starts under the painting, inside what is shown
      const seen = room && view1
        ? { x: Math.max(0, -view1.x / first), y: Math.max(0, -view1.y / first), w: Math.min(size.w, room.w / first), h: Math.min(size.h, room.h / first) }
        : { x: 0, y: 0, ...size };
      const a: Point = demo ? [DEMO_PHOTO.ref.a[0] * u, DEMO_PHOTO.ref.a[1] * u] : [seen.x + seen.w * 0.18, seen.y + seen.h * 0.8];
      const b: Point = demo ? [DEMO_PHOTO.ref.b[0] * u, DEMO_PHOTO.ref.b[1] * u] : [seen.x + seen.w * 0.82, seen.y + seen.h * 0.8];
      const hungCm = turnedInRoom ? { w: outer.h, h: outer.w } : outer;
      const guess = guessPixelsPerCm(size, hungCm, room && first ? { w: room.w / first, h: room.h / first } : size);
      const ppc = pixelsPerCm(a, b, cm, guess);
      const quad = rectQuad(centre, paintingPixels(outer, ppc, turnedInRoom));
      setScene({ photo: size, a, b, cm, guess, quad, angled: false, turned: turnedInRoom });
      setCmText(cm ? String(cm) : "");
      setUserBrightness(null);
      setStep("place");
      setStatus("photo");
      sampleLight(quad);
    },
    [outer, turnedInRoom, sampleLight, status]
  );

  const openPhoto = useCallback(
    async (src: string, file: File | null) => {
      const token = ++loadToken.current;
      setError(null);
      setStatus("opening");
      const img = new Image();
      img.decoding = "async";
      img.src = src;
      try {
        await img.decode();
        if (token !== loadToken.current) return;
        showPhoto(img, !file);
      } catch {
        if (token !== loadToken.current) return;
        setError(file && isHeic(file) ? t.room.own.heic : t.room.own.broken);
        setStatus("start");
      } finally {
        img.src = "";
        if (file) URL.revokeObjectURL(src);
      }
    },
    [showPhoto]
  );

  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) void openPhoto(URL.createObjectURL(file), file);
  };

  const newPhoto = () => {
    forget();
    setScene(null);
    setStatus("start");
  };

  /* ---------- the stage and the view ---------- */
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setStage((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A new photo, or a phone turned: the first view again, centred on the painting. The stage also changes height a
  // little with each step's controls: a view the visitor has zoomed or moved stays as it is then.
  const [viewFor, setViewFor] = useState<{ photo: Size; stage: Size; first: PhotoView } | null>(null);
  if (scene && stage && stage.w && stage.h && (viewFor?.photo !== scene.photo || viewFor.stage !== stage)) {
    const moved = view && viewFor && viewFor.photo === scene.photo && viewFor.stage.w === stage.w && view !== viewFor.first;
    const next = moved ? clampView(view, scene.photo, stage) : initialView(scene.photo, stage, centroid(scene.quad));
    setViewFor({ photo: scene.photo, stage, first: moved ? viewFor.first : next });
    setView(next);
  }

  const zoomBy = (factor: number, at?: Point) => {
    if (!scene || !view || !stage) return;
    setView(zoomView(view, view.scale * factor, at ?? [stage.w / 2, stage.h / 2], scene.photo, stage));
  };

  // The wheel zooms about the pointer. It is added by hand so it can keep the page from scrolling.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!scene || !view || !stage) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView(zoomView(view, view.scale * Math.exp(-e.deltaY * 0.0015), [e.clientX - r.left, e.clientY - r.top], scene.photo, stage));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [scene, view, stage]);

  /* ---------- changing the scene ---------- */
  // A new scale keeps the painting where it is and its angle: the corners move toward or away from its centre.
  const rescaled = (s: Scene, next: Partial<Pick<Scene, "a" | "b" | "cm">>): Scene => {
    const n = { ...s, ...next };
    const quad = s.angled ? scaleQuad(s.quad, ppcOf(n) / ppcOf(s)) : rectQuad(centroid(s.quad), paintingPixels(outer, ppcOf(n), s.turned));
    return { ...n, quad };
  };

  const straighten = (turned?: boolean) => {
    if (!scene) return;
    const tr = turned ?? scene.turned;
    const quad = rectQuad(centroid(scene.quad), paintingPixels(outer, ppcOf(scene), tr));
    setScene({ ...scene, quad, angled: false, turned: tr });
    sampleLight(quad);
  };

  const onCm = (value: string) => {
    setCmText(value);
    const v = parseFloat(value.replace(",", "."));
    if (scene) setScene(rescaled(scene, { cm: v > 0 ? v : null }));
  };

  /* ---------- pointer: handles, the painting, panning and pinching ---------- */
  const toPhoto = (clientX: number, clientY: number): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    return [(clientX - r.left - view!.x) / view!.scale, (clientY - r.top - view!.y) / view!.scale];
  };
  const toStage = (clientX: number, clientY: number): Point => {
    const r = stageRef.current!.getBoundingClientRect();
    return [clientX - r.left, clientY - r.top];
  };

  const moveHandle = (s: Scene, handle: Handle, p: Point): Scene => {
    const q = clampPoint(p, s.photo);
    if (handle === "a" || handle === "b") return rescaled(s, { [handle]: q });
    const quad = s.quad.map((c, i) => (i === handle ? q : c)) as Quad;
    return { ...s, quad, angled: true };
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!scene || !view || status !== "photo") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, toStage(e.clientX, e.clientY));
    stageRef.current!.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [p, q] = [...pointers.current.values()] as [Point, Point];
      drag.current = { kind: "pinch", dist: dist(p, q), mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], view };
      return;
    }
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-handle]");
    const p = toPhoto(e.clientX, e.clientY);
    if (target) {
      const h = target.dataset.handle!;
      drag.current = { kind: "handle", handle: h === "a" || h === "b" ? h : (Number(h) as Handle) };
      setMeasuring(h === "a" || h === "b");
    } else if (inQuad(scene.quad, p)) {
      drag.current = { kind: "art", from: p, quad: scene.quad };
    } else {
      drag.current = { kind: "pan", from: toStage(e.clientX, e.clientY), view };
    }
    e.preventDefault();
    setDragging(true);
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, toStage(e.clientX, e.clientY));
    const d = drag.current;
    if (!d || !scene || !view || !stage) return;
    if (d.kind === "pinch") {
      const [p, q] = [...pointers.current.values()] as [Point, Point];
      const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const zoomed = zoomView(d.view, d.view.scale * (dist(p, q) / (d.dist || 1)), d.mid, scene.photo, stage);
      setView(clampView({ ...zoomed, x: zoomed.x + mid[0] - d.mid[0], y: zoomed.y + mid[1] - d.mid[1] }, scene.photo, stage));
    } else if (d.kind === "pan") {
      const at = toStage(e.clientX, e.clientY);
      setView(clampView({ ...d.view, x: d.view.x + at[0] - d.from[0], y: d.view.y + at[1] - d.from[1] }, scene.photo, stage));
    } else if (d.kind === "art") {
      const p = toPhoto(e.clientX, e.clientY);
      setScene({ ...scene, quad: moveQuadWithin(d.quad, p[0] - d.from[0], p[1] - d.from[1], scene.photo) });
    } else {
      setScene(moveHandle(scene, d.handle, toPhoto(e.clientX, e.clientY)));
    }
  };

  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pinch") {
      // One finger stays down: it does nothing until lifted.
      drag.current = null;
    } else if (pointers.current.size === 0) {
      drag.current = null;
      setDragging(false);
      setMeasuring(false);
      if (scene && (d.kind === "art" || (d.kind === "handle" && typeof d.handle === "number"))) sampleLight(scene.quad);
    }
  };

  /* ---------- keyboard: every handle and the painting move with the arrows ---------- */
  const arrow = (e: ReactKeyboardEvent): Point | null => {
    const n = (e.shiftKey ? 20 : 2) / (view?.scale || 1);
    const by: Record<string, Point> = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] };
    return by[e.key] ?? null;
  };
  const keyHandle = (handle: Handle) => (e: ReactKeyboardEvent) => {
    const d = arrow(e);
    if (!d || !scene) return;
    e.preventDefault();
    const at = handle === "a" || handle === "b" ? scene[handle] : scene.quad[handle];
    setScene(moveHandle(scene, handle, [at[0] + d[0], at[1] + d[1]]));
  };
  const keyArt = (e: ReactKeyboardEvent) => {
    const d = arrow(e);
    if (!d || !scene) return;
    e.preventDefault();
    setScene({ ...scene, quad: moveQuadWithin(scene.quad, d[0], d[1], scene.photo) });
  };
  const keyUp = () => scene && sampleLight(scene.quad);

  /* ---------- drawing ---------- */
  let layer: CSSProperties | undefined;
  let art: CSSProperties | undefined;
  let pic: CSSProperties | undefined;
  let estimate = "";
  if (scene && view) {
    const ppc = ppcOf(scene);
    const hung = paintingPixels(outer, ppc, scene.turned);
    layer = {
      width: scene.photo.w,
      height: scene.photo.h,
      transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
      ["--ik" as string]: 1 / view.scale
    };
    const b = userBrightness ?? light.brightness;
    art = {
      width: hung.w,
      height: hung.h,
      transform: `matrix3d(${homography(hung.w, hung.h, scene.quad).join(",")})`,
      ["--b" as string]: b.toFixed(3),
      ["--tint" as string]: `rgb(${light.tint.map((x) => Math.round(x * 255)).join(" ")})`,
      ["--sh" as string]: ppc.toFixed(4)
    };
    pic = {
      width: outer.w * ppc,
      height: outer.h * ppc,
      transform: `translate(-50%, -50%) rotate(${scene.turned ? 90 : 0}deg)`
    };
    const size = sizeText(outer).replaceAll(" ", "\u00a0");
    estimate = scene.cm ? t.room.own.sizeKnown(artwork.framed ? t.room.framed(size) : size) : t.room.own.sizeGuess;
  }
  const brightness = Math.round((userBrightness ?? light.brightness) * 100);
  // The length sits on the middle of the line; on a line too short for it, just below.
  const tag = (s: Scene, scale: number): CSSProperties => {
    const short = dist(s.a, s.b) * scale < 210;
    return { left: (s.a[0] + s.b[0]) / 2, top: (s.a[1] + s.b[1]) / 2 + (short ? 48 / scale : 0) };
  };
  const at = (p: Point): CSSProperties => ({ left: p[0], top: p[1] });
  const canZoomIn = !!(scene && view && stage && view.scale < maxScale(scene.photo, stage) - 1e-6);
  const canZoomOut = !!(scene && view && stage && Math.abs(clampView({ ...view, scale: 0 }, scene.photo, stage).scale - view.scale) > 1e-6);

  return createPortal(
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={`${ids}-title`}
      data-step={status === "photo" ? step : undefined}
      data-dragging={dragging || undefined}
      data-measuring={measuring || undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={styles.top}>
        <h2 id={`${ids}-title`}>{t.room.ownWall}</h2>
        <div className={styles.topActions}>
          {status === "photo" ? (
            <>
              <button type="button" className={styles.icon} aria-label={t.room.own.zoomOut} disabled={!canZoomOut} onClick={() => zoomBy(1 / 1.4)}>
                <MinusIcon />
              </button>
              <button type="button" className={styles.icon} aria-label={t.room.own.zoomIn} disabled={!canZoomIn} onClick={() => zoomBy(1.4)}>
                <PlusIcon />
              </button>
            </>
          ) : null}
          <button type="button" className={styles.icon} aria-label={t.room.own.close} onClick={close}>
            <CloseIcon />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={styles.stage}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {status !== "photo" ? (
          <div className={styles.start}>
            <p className={styles.lead}>{t.room.own.lead}</p>
            <label className={`${styles.btn} ${styles.main}`}>
              <input type="file" accept="image/*" onChange={pickFile} disabled={status === "opening"} />
              <WallIcon />
              <span>{status === "opening" ? t.room.own.opening : t.room.own.pick}</span>
            </label>
            <button type="button" className={styles.btn} disabled={status === "opening"} onClick={() => void openPhoto(DEMO_PHOTO.src, null)}>
              {t.room.own.demo}
            </button>
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <p className={styles.privacy}>{t.room.own.privacy}</p>
          </div>
        ) : null}

        <div className={styles.layer} style={layer} hidden={status !== "photo" || !view}>
          <div className={styles.clip} role="img" aria-label={t.room.own.photo}>
            <canvas ref={canvasRef} className={styles.photo} />
            {scene && art ? (
              <div className={styles.art} style={art}>
                <div className={styles.pic} style={pic}>
                  {painting}
                </div>
                <i className={styles.tint} />
              </div>
            ) : null}
          </div>
          {scene ? (
            <>
              {/* The painting's keyboard handle: the same quad, on top, outside the clip so it can take focus. */}
              <div
                className={styles.grab}
                style={art ? { width: art.width, height: art.height, transform: art.transform } : undefined}
                tabIndex={0}
                role="group"
                aria-roledescription={t.room.own.painting}
                aria-label={artwork.title}
                aria-describedby={`${ids}-hint`}
                onKeyDown={keyArt}
                onKeyUp={keyUp}
              />
              <svg className={styles.line} viewBox={`0 0 ${scene.photo.w} ${scene.photo.h}`} aria-hidden="true">
                <line x1={scene.a[0]} y1={scene.a[1]} x2={scene.b[0]} y2={scene.b[1]} />
              </svg>
              <button type="button" className={`${styles.handle} ${styles.end}`} data-handle="a" style={at(scene.a)} aria-label={t.room.own.lineStart} aria-describedby={`${ids}-hint`} onKeyDown={keyHandle("a")} />
              <button type="button" className={`${styles.handle} ${styles.end}`} data-handle="b" style={at(scene.b)} aria-label={t.room.own.lineEnd} aria-describedby={`${ids}-hint`} onKeyDown={keyHandle("b")} />
              {view ? (
                <button
                  type="button"
                  className={styles.tag}
                  style={tag(scene, view.scale)}
                  data-empty={!scene.cm || undefined}
                  aria-label={`${t.room.own.lengthLabel}: ${scene.cm ? t.room.own.lengthValue(cmText) : t.room.own.lengthAsk}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    cmRef.current?.focus();
                    cmRef.current?.select();
                  }}
                >
                  {scene.cm ? t.room.own.lengthValue(cmText) : t.room.own.lengthAsk}
                </button>
              ) : null}
              {scene.quad.map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className={`${styles.handle} ${styles.corner}`}
                  data-handle={i}
                  style={at(c)}
                  aria-label={t.room.own.corner(i + 1)}
                  aria-describedby={`${ids}-hint`}
                  onKeyDown={keyHandle(i as Handle)}
                  onKeyUp={keyUp}
                />
              ))}
            </>
          ) : null}
        </div>
      </div>
      <p id={`${ids}-hint`} hidden>
        {t.room.own.moveHint}
      </p>

      {status === "photo" && scene ? (
        <div className={styles.bar}>
          <div className={styles.steps} role="group" aria-label={t.room.own.stepsLabel}>
            {STEPS.map((s) => (
              <button key={s} type="button" aria-pressed={step === s} onClick={() => setStep(s)}>
                {t.room.own.steps[s]}
              </button>
            ))}
          </div>
          {step === "scale" ? (
            <div className={styles.step}>
              <p>{t.room.own.scaleHelp}</p>
              <label className={styles.cm}>
                <span>{t.room.own.lengthLabel}</span>
                <input
                  ref={cmRef}
                  enterKeyHint="done"
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  type="text"
                  inputMode="decimal"
                  value={cmText}
                  placeholder={t.room.own.length}
                  onChange={(e) => onCm(e.target.value)}
                />{" "}
                cm
              </label>
              <p className={styles.estimate} aria-live="polite">
                {estimate}
              </p>
            </div>
          ) : null}
          {step === "place" ? (
            <div className={styles.step}>
              <p>
                {t.room.own.placeHelp} {estimate}
              </p>
              {scene.cm ? null : (
                <button type="button" className={`${styles.btn} ${styles.small} ${styles.measure}`} onClick={() => setStep("scale")}>
                  {t.room.own.measure}
                </button>
              )}
              <label className={styles.range}>
                {t.room.own.brightness}
                <input type="range" min={40} max={120} step={1} value={brightness} onChange={(e) => setUserBrightness(Number(e.target.value) / 100)} />
                <output>{brightness} %</output>
              </label>
              {artwork.turnable ? (
                <button type="button" className={`${styles.btn} ${styles.small}`} aria-pressed={scene.turned} onClick={() => straighten(!scene.turned)}>
                  <TurnIcon />
                  {t.room.turn}
                </button>
              ) : null}
            </div>
          ) : null}
          {step === "angle" ? (
            <div className={styles.step}>
              <p>{t.room.own.angleHelp}</p>
              <button type="button" className={`${styles.btn} ${styles.small}`} onClick={() => straighten()}>
                {t.room.own.straighten}
              </button>
            </div>
          ) : null}
          <div className={styles.foot}>
            <button type="button" className={styles.link} onClick={newPhoto}>
              {t.room.own.newPhoto}
            </button>
            <button type="button" className={`${styles.btn} ${styles.done}`} onClick={() => (step === "place" ? close() : setStep("place"))}>
              {t.room.own.done}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>,
    document.body
  );
}
