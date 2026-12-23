"use client";

// The full-screen viewer: the painting fitted to the screen, then zoom (wheel, pinch, double tap, keys, buttons) down
// into the brushwork on the largest picture, drag to move, arrows or a swipe to the previous and next work, and a
// quarter turn for works that hang either way. It opens from the painting on the page and returns to it, or, closed on
// another work, goes to that work's page.
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import type { ColourVersion } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { srcSet, pictureUrl } from "@/lib/pictures";
import { paintingSize, sizeText } from "@/lib/public/sizes";
import type { ViewerEntry } from "@/lib/public/queries";
import { accentOf, tone, wallFor } from "@/lib/site/colour";
import { Icon } from "./icon";
import { leaveViewer } from "./transitions";
import { prefersReducedMotion } from "./use-reduced-motion";

type Opener = (entry: ViewerEntry, origin: HTMLElement | null) => void;
let opener: Opener | null = null;
/** Opens the viewer on a work, from the element it grows out of. */
export const openViewer: Opener = (entry, origin) => opener?.(entry, origin);

let listPromise: Promise<ViewerEntry[]> | null = null;
const loadList = () =>
  (listPromise ??= fetch("/api/teokset")
    .then((r) => (r.ok ? (r.json() as Promise<ViewerEntry[]>) : []))
    .catch(() => {
      listPromise = null;
      return [];
    }));

/** Fetches a work's picture at the width it will be shown at, so it is there when the visitor steps to it. */
function preload({ picture }: ViewerEntry, width: number) {
  const box = document.createElement("picture");
  for (const format of ["avif", "webp"] as const) {
    const source = document.createElement("source");
    source.type = `image/${format}`;
    source.sizes = `${width}px`;
    source.srcset = srcSet(picture.renditionId, picture.files, format);
    box.append(source);
  }
  const img = document.createElement("img");
  box.append(img);
  const largest = picture.files.filter((f) => f.format === "webp").at(-1);
  if (largest) img.src = pictureUrl(picture.renditionId, largest.file);
  return img;
}

const workPath = (slug: string) => `/teokset/${slug}`;
/** On a work's page, and showing another work. */
const elsewhere = (slug: string) => location.pathname.startsWith("/teokset/") && decodeURIComponent(location.pathname) !== workPath(slug);

const EASE = "cubic-bezier(.2,.7,.2,1)";
const pad = () => (innerWidth < 700 ? 0 : 48);
/** The middle of the viewer's stage (the whole screen). */
const centre = (): [number, number] => [innerWidth / 2, innerHeight / 2];

export function Viewer({ version, stripe }: { version: ColourVersion; stripe: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const [canFill, setCanFill] = useState(false);
  const [filled, setFilled] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [entry, setEntry] = useState<ViewerEntry | null>(null);
  const [list, setList] = useState<ViewerEntry[]>([]);
  const [zoomText, setZoomText] = useState("100 %");
  const [zoomed, setZoomed] = useState(false);
  const [turned, setTurned] = useState(false);
  const [sizes, setSizes] = useState("100vw");
  // s: zoom; tx, ty: pan; fitW, fitH: the painting fitted to the stage; rot and base: a quarter turn and the scale
  // that keeps the turned painting fitted.
  const V = useRef({ s: 1, tx: 0, ty: 0, fitW: 0, fitH: 0, rot: 0, base: 1, origin: null as HTMLElement | null, requested: 0 });
  const current = useRef<ViewerEntry | null>(null);

  const stageRect = () => stage.current!.getBoundingClientRect();
  const fitRect = useCallback((e: ViewerEntry) => {
    const r = stageRect(), p = pad();
    const k = Math.min((r.width - p * 2) / e.picture.width, (r.height - p * 2) / e.picture.height);
    return { w: e.picture.width * k, h: e.picture.height * k, x: r.left + (r.width - e.picture.width * k) / 2, y: r.top + (r.height - e.picture.height * k) / 2 };
  }, []);
  const maxScale = () => (current.current ? Math.max(3, (current.current.picture.width / V.current.fitW) * 2) : 3);

  const apply = useCallback((animate: boolean) => {
    const v = V.current, el = img.current, r = stage.current?.getBoundingClientRect();
    if (!el || !r) return;
    const [w, h] = v.rot ? [v.fitH * v.base, v.fitW * v.base] : [v.fitW, v.fitH];
    const mx = Math.max(0, (w * v.s - r.width) / 2), my = Math.max(0, (h * v.s - r.height) / 2);
    v.tx = Math.min(mx, Math.max(-mx, v.tx));
    v.ty = Math.min(my, Math.max(-my, v.ty));
    el.style.transition = animate && !prefersReducedMotion() ? `transform .35s ${EASE}` : "none";
    el.style.transform = `translate(${v.tx}px, ${v.ty}px) scale(${v.s * v.base})${v.rot ? ` rotate(${v.rot}deg)` : ""}`;
    setZoomText(`${Math.round(v.s * 100)} %`);
    setZoomed(v.s > 1.01);
    // Ask for a bigger picture once the zoom needs more pixels than the one on screen has.
    const need = Math.ceil(v.fitW * v.s * v.base);
    if (need > v.requested * 1.15) {
      v.requested = need;
      setSizes(`${need}px`);
    }
  }, []);

  const zoomAt = useCallback(
    (ns: number, px: number, py: number, animate: boolean) => {
      const v = V.current, r = stageRect();
      ns = Math.min(maxScale(), Math.max(1, ns));
      const cx = px - (r.left + r.width / 2), cy = py - (r.top + r.height / 2);
      v.tx = cx - (ns / v.s) * (cx - v.tx);
      v.ty = cy - (ns / v.s) * (cy - v.ty);
      v.s = ns;
      apply(animate);
    },
    [apply]
  );
  const reset = useCallback(() => {
    Object.assign(V.current, { s: 1, tx: 0, ty: 0 });
    apply(true);
  }, [apply]);

  /** Fits a work to the stage, unzoomed and unturned. */
  const layout = useCallback(
    (e: ViewerEntry) => {
      const f = fitRect(e), sr = stageRect(), v = V.current;
      Object.assign(v, { s: 1, tx: 0, ty: 0, rot: 0, base: 1, fitW: f.w, fitH: f.h, requested: Math.ceil(f.w) });
      setTurned(false);
      setSizes(`${Math.ceil(f.w)}px`);
      Object.assign(img.current!.style, { width: `${f.w}px`, height: `${f.h}px`, left: `${f.x - sr.left}px`, top: `${f.y - sr.top}px` });
      apply(false);
      document.dispatchEvent(new CustomEvent("viewer:load", { detail: { tint: e.valoTint ?? accentOf(e.picture) } }));
      return f;
    },
    [apply, fitRect]
  );

  /**
   * Puts a work on the stage. Each work has an image element of its own (keyed below), in the page before it is laid
   * out: one element for all would keep showing the last work, stretched to the new one's shape, until its file came.
   */
  const mount = useCallback(
    (e: ViewerEntry) => {
      const width = Math.ceil(fitRect(e).w);
      flushSync(() => {
        setSizes(`${width}px`);
        setEntry(e);
      });
      current.current = e;
      return layout(e);
    },
    [fitRect, layout]
  );

  const open = useCallback<Opener>(
    (e, origin) => {
      const d = dialog.current;
      if (!d) return;
      V.current.origin = origin;
      setCanFill(document.fullscreenEnabled);
      document.documentElement.classList.add("viewer-open");
      d.showModal();
      d.querySelector<HTMLButtonElement>(".vw-close")?.focus({ preventScroll: true });
      loadList().then((all) => setList(all.some((x) => x.slug === e.slug) ? all : [e]));
      const to = mount(e);
      // The picture it grows out of stands in until the full-screen one has loaded.
      if (origin instanceof HTMLImageElement && origin.complete && origin.currentSrc) img.current!.style.backgroundImage = `url("${origin.currentSrc}")`;
      const from = origin?.getBoundingClientRect();
      if (prefersReducedMotion() || !from || !from.width) {
        d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: prefersReducedMotion() ? 150 : 300 });
        return;
      }
      d.animate([{ backgroundColor: "rgba(0,0,0,0)" }, { backgroundColor: getComputedStyle(d).backgroundColor }], { duration: 420, easing: "ease-out" });
      d.querySelectorAll(".vw-top, .vw-bar, .vw-hint").forEach((el) => el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }], { duration: 500 }));
      img.current!.animate(
        [
          { transform: `translate(${from.left + from.width / 2 - (to.x + to.w / 2)}px, ${from.top + from.height / 2 - (to.y + to.h / 2)}px) scale(${from.width / to.w})` },
          { transform: "translate(0,0) scale(1)" }
        ],
        { duration: 520, easing: "cubic-bezier(.2,.75,.15,1)" }
      );
    },
    [mount]
  );

  useEffect(() => {
    opener = open;
    return () => {
      opener = null;
    };
  }, [open]);

  const close = useCallback(async () => {
    const d = dialog.current, v = V.current;
    if (!d?.open || closing.current) return;
    closing.current = true;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    const el = img.current!;
    const finish = () => {
      closing.current = false;
      d.close();
      document.documentElement.classList.remove("viewer-open");
      [d, ...d.querySelectorAll("*")].forEach((x) => x.getAnimations().forEach((a) => a.cancel()));
      setEntry(null);
      document.dispatchEvent(new CustomEvent("viewer:close"));
      v.origin?.closest<HTMLElement>("button, a")?.focus({ preventScroll: true });
    };
    const slug = current.current?.slug;
    if (slug && elsewhere(slug)) {
      // In place of the page it was opened on, so Back still goes to where the visitor came from.
      leaveViewer({ img: el, close: finish });
      router.replace(workPath(slug));
      return;
    }
    // Return to the painting it came from, if that is the same work and still on screen.
    const back = v.origin?.isConnected && v.origin.dataset.slug === current.current?.slug ? v.origin.getBoundingClientRect() : null;
    if (prefersReducedMotion() || !back || back.bottom < 0 || back.top > innerHeight) {
      d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: prefersReducedMotion() ? 120 : 220, fill: "forwards" }).onfinish = finish;
      return;
    }
    const [sx, sy] = centre();
    const t1 = `translate(${back.left + back.width / 2 - sx}px, ${back.top + back.height / 2 - sy}px) scale(${back.width / v.fitW})`;
    d.querySelectorAll(".vw-top, .vw-bar, .vw-hint").forEach((x) => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" }));
    d.animate([{ backgroundColor: getComputedStyle(d).backgroundColor }, { backgroundColor: "rgba(0,0,0,0)" }], { duration: 420, fill: "forwards" });
    el.animate([{ transform: el.style.transform }, { transform: t1 }], { duration: 440, easing: "cubic-bezier(.3,0,.2,1)", fill: "forwards" }).onfinish = finish;
  }, [router]);

  // The work's own page is fetched while it is looked at, so closing the viewer goes there at once.
  useEffect(() => {
    if (!entry || !elsewhere(entry.slug)) return;
    const timer = setTimeout(() => router.prefetch(workPath(entry.slug), { kind: "full" as PrefetchKind }), 200);
    return () => clearTimeout(timer);
  }, [entry, router]);

  // The whole screen, without the browser's bars. An iPhone's browser can't, so the button isn't there.
  useEffect(() => {
    const onChange = () => setFilled(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const fill = () => void (document.fullscreenElement ? document.exitFullscreen() : screen.current!.requestFullscreen({ navigationUI: "hide" })).catch(() => {});

  const step = useCallback(
    (d: number) => {
      const all = list.length ? list : current.current ? [current.current] : [];
      if (all.length < 2 || !current.current) return;
      const i = all.findIndex((x) => x.slug === current.current!.slug);
      const next = all[(i + d + all.length) % all.length]!;
      if (prefersReducedMotion()) return void mount(next);
      const el = img.current!;
      el.animate([{ opacity: 1, transform: el.style.transform }, { opacity: 0, transform: `translateX(${-d * 40}px)` }], { duration: 160, easing: "ease-in" }).onfinish = () => {
        mount(next);
        img.current!.animate([{ opacity: 0, transform: `translateX(${d * 40}px)` }, { opacity: 1, transform: "translateX(0)" }], { duration: 280, easing: EASE });
      };
    },
    [mount, list]
  );

  // The works on either side are fetched while this one is looked at.
  useEffect(() => {
    if (!entry || list.length < 2) return;
    const i = list.findIndex((x) => x.slug === entry.slug);
    if (i < 0) return;
    for (const d of [1, -1]) {
      const near = list[(i + d + list.length) % list.length]!;
      preload(near, Math.ceil(fitRect(near).w));
    }
  }, [entry, list, fitRect]);

  const turn = useCallback(() => {
    const v = V.current, r = stageRect(), p = pad();
    v.rot = v.rot ? 0 : 90;
    v.base = v.rot ? Math.min((r.width - p * 2) / v.fitH, (r.height - p * 2) / v.fitW) : 1;
    Object.assign(v, { s: 1, tx: 0, ty: 0 });
    setTurned(!!v.rot);
    apply(true);
  }, [apply]);

  // Keys, wheel, pinch and drag.
  useEffect(() => {
    const d = dialog.current, st = stage.current;
    if (!d || !st) return;
    const onKey = (e: KeyboardEvent) => {
      const v = V.current, [cx, cy] = centre(), k = e.key, pan = 90;
      if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") {
        if ((e.target as Element).closest("button") && (k === "ArrowUp" || k === "ArrowDown") && v.s <= 1.01) return;
        e.preventDefault();
        if (v.s > 1.01) {
          v.tx += k === "ArrowLeft" ? pan : k === "ArrowRight" ? -pan : 0;
          v.ty += k === "ArrowUp" ? pan : k === "ArrowDown" ? -pan : 0;
          apply(true);
        } else if (k === "ArrowLeft") step(-1);
        else if (k === "ArrowRight") step(1);
      } else if (k === "+" || k === "=") {
        e.preventDefault();
        zoomAt(v.s * 1.6, cx, cy, true);
      } else if (k === "-") {
        e.preventDefault();
        zoomAt(v.s / 1.6, cx, cy, true);
      } else if (k === "0") {
        e.preventDefault();
        reset();
      }
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(V.current.s * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY, false);
    };
    const toggleZoom = (x: number, y: number) => (V.current.s > 1.01 ? reset() : zoomAt(2.5, x, y, true));
    const onDouble = (e: MouseEvent) => toggleZoom(e.clientX, e.clientY);
    const pts = new Map<number, [number, number]>();
    let pinch: { d: number; s: number } | null = null;
    let drag: { x: number; y: number; tx: number; ty: number; moved: boolean } | null = null;
    let tapAt = 0;
    const down = (e: PointerEvent) => {
      st.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()] as [[number, number], [number, number]];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: V.current.s };
        drag = null;
      } else drag = { x: e.clientX, y: e.clientY, tx: V.current.tx, ty: V.current.ty, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()] as [[number, number], [number, number]];
        zoomAt(pinch.s * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false);
      } else if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (V.current.s > 1.01) {
          V.current.tx = drag.tx + dx;
          V.current.ty = drag.ty + dy;
          apply(false);
        }
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (drag && !drag.moved && e.pointerType === "touch") {
        // Double tap toggles zoom on touch screens (dblclick is unreliable there).
        const now = performance.now();
        if (now - tapAt < 300) {
          toggleZoom(e.clientX, e.clientY);
          tapAt = 0;
        } else tapAt = now;
      } else if (drag && drag.moved && V.current.s <= 1.01 && e.pointerType !== "mouse") {
        // A sideways swipe at full view moves to the neighbouring work.
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1);
      }
      drag = null;
    };
    const onResize = () => d.open && current.current && layout(current.current);
    d.addEventListener("keydown", onKey);
    st.addEventListener("wheel", onWheel, { passive: false });
    st.addEventListener("dblclick", onDouble);
    st.addEventListener("pointerdown", down);
    st.addEventListener("pointermove", move);
    st.addEventListener("pointerup", up);
    st.addEventListener("pointercancel", up);
    addEventListener("resize", onResize);
    return () => {
      d.removeEventListener("keydown", onKey);
      st.removeEventListener("wheel", onWheel);
      st.removeEventListener("dblclick", onDouble);
      st.removeEventListener("pointerdown", down);
      st.removeEventListener("pointermove", move);
      st.removeEventListener("pointerup", up);
      st.removeEventListener("pointercancel", up);
      removeEventListener("resize", onResize);
    };
  }, [apply, layout, reset, step, zoomAt]);

  const wall = entry ? (entry.wallColour ?? wallFor(entry.picture)) : "#181715";
  const skin =
    version === "huoneet" ? { bg: wall, tone: tone(wall) } : version === "valo" ? { bg: "transparent", tone: "light" as const } : { bg: "#1f2a44", tone: "dark" as const };
  const index = entry ? list.findIndex((x) => x.slug === entry.slug) : -1;
  const largest = entry?.picture.files.filter((f) => f.format === "webp").at(-1);

  return (
    <dialog
      ref={dialog}
      className={`viewer${zoomed ? " zoomed" : ""}`}
      aria-label={t.viewer.label}
      data-tone={skin.tone}
      style={{ "--vwall": skin.bg, "--vtint": entry?.valoTint ?? (entry ? accentOf(entry.picture) : undefined), "--accent": entry ? accentOf(entry.picture) : undefined } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault();
        void close();
      }}
    >
      {/* What fills the screen: a dialog itself may not. */}
      <div className="vw-screen" ref={screen}>
      <div className="vw-stage" ref={stage}>
        {/* A new image element for each work: see mount(). React's updates leave the place and zoom set on it alone. */}
        <picture key={entry?.picture.renditionId ?? ""}>
          {entry ? <source type="image/avif" srcSet={srcSet(entry.picture.renditionId, entry.picture.files, "avif")} sizes={sizes} /> : null}
          {entry ? <source type="image/webp" srcSet={srcSet(entry.picture.renditionId, entry.picture.files, "webp")} sizes={sizes} /> : null}
          <img
            ref={img}
            className="vw-img"
            src={entry && largest ? pictureUrl(entry.picture.renditionId, largest.file) : undefined}
            alt={entry ? `${entry.title}${entry.year ? `, ${entry.year}` : ""}` : ""}
            width={entry?.picture.width}
            height={entry?.picture.height}
            draggable={false}
            style={entry ? { backgroundImage: `url(${entry.picture.lqip})` } : undefined}
          />
        </picture>
      </div>
      <div className="vw-top">
        <p className="vw-title">
          {entry ? (
            <>
              <em>{entry.title}</em>
              {entry.year ? `, ${entry.year}` : ""} <span>{entry.widthCm && entry.heightCm ? sizeText(paintingSize(entry)) : ""}</span>
            </>
          ) : null}
        </p>
        <i className="vw-pal" aria-hidden="true" hidden={!stripe}>
          {entry?.picture.palette.map((c, i) => <span key={i} style={{ "--c": c } as CSSProperties} />)}
        </i>
        <button type="button" className="vw-btn vw-close" aria-label={t.viewer.close} onClick={() => void close()}>
          <Icon name="close" />
        </button>
      </div>
      <div className="vw-bar">
        <button type="button" className="vw-btn" aria-label={t.viewer.prev} onClick={() => step(-1)} disabled={list.length < 2}>
          <Icon name="prev" />
        </button>
        <span className="vw-count" aria-live="polite">
          {index >= 0 ? `${index + 1} / ${list.length}` : ""}
        </span>
        <button type="button" className="vw-btn" aria-label={t.viewer.next} onClick={() => step(1)} disabled={list.length < 2}>
          <Icon name="next" />
        </button>
        <span className="vw-sep" />
        <button type="button" className="vw-btn" aria-label={t.viewer.zoomOut} onClick={() => zoomAt(V.current.s / 1.6, ...centre(), true)}>
          <Icon name="minus" />
        </button>
        <button type="button" className="vw-zoom" aria-label={`${t.viewer.reset}, ${zoomText}`} title={t.viewer.reset} onClick={reset}>
          {zoomText}
        </button>
        <button type="button" className="vw-btn" aria-label={t.viewer.zoomIn} onClick={() => zoomAt(V.current.s * 1.6, ...centre(), true)}>
          <Icon name="plus" />
        </button>
        {canFill ? (
          <button type="button" className="vw-btn" aria-label={filled ? t.viewer.leaveFullscreen : t.viewer.fullscreen} onClick={fill}>
            <Icon name={filled ? "unfill" : "fill"} />
          </button>
        ) : null}
        {entry?.turnable ? (
          <button type="button" className="vw-btn" data-vw="turn" aria-label={t.viewer.turn} aria-pressed={turned} onClick={turn}>
            <Icon name="turn" />
          </button>
        ) : null}
      </div>
      <p className="vw-hint">{t.viewer.hint}</p>
      </div>
    </dialog>
  );
}
