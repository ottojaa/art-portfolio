"use client";

// Crop and straighten: she drags the painting's four corners on the original photo (finger, mouse or arrow keys)
// with a magnifier under the finger, types the real size that sets the shape, and sees the straightened picture
// live. Corners are suggested where the photo makes it clear. Everything is redone from the original each time.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { recropPhotoAction, saveArtworkEditsAction } from "@/app/hallinta/_actions/artworks";
import type { ArtworkInput } from "@/lib/artworks/input";
import type { Corners, LightAdjust, Point } from "@/lib/db/schema";
import { formatSize } from "@/lib/format";
import { t } from "@/lib/labels";
import { applyAdjust, NO_ADJUST } from "@/lib/photos/adjust";
import { estimateAspect, shapeMismatch } from "@/lib/photos/aspect";
import { findCorners } from "@/lib/photos/find-corners";
import { squareToQuad } from "@/lib/photos/perspective";
import { Icon } from "../icons";
import styles from "./crop-editor.module.css";

const c = t.studio.crop;
const NAMES = [c.corner.tl, c.corner.tr, c.corner.br, c.corner.bl];
const SHAPE_WARNING = 1.15;
const MAGNIFIER = 150;
const ZOOM = 3.5;

interface Props {
  artworkId: string;
  revision: number;
  input: ArtworkInput;
  published: boolean;
  photo: { id: string; width: number; height: number; corners: Corners | null; adjust: LightAdjust | null };
}

const parse = (value: string) => {
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 2000 ? n : null;
};
const ratio = (aspect: number) => `${aspect.toFixed(2).replace(".", ",")} : 1`;
const inset = (w: number, h: number): Corners => [
  { x: w * 0.1, y: h * 0.1 },
  { x: w * 0.9, y: h * 0.1 },
  { x: w * 0.9, y: h * 0.9 },
  { x: w * 0.1, y: h * 0.9 }
];
const whole = (w: number, h: number): Corners => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h }
];
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CropEditor({ artworkId, revision, input, published, photo }: Props) {
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const magnifier = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const source = useRef<{ data: ImageData; scale: number } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [display, setDisplay] = useState({ width: 0, height: 0 });
  const [corners, setCorners] = useState<Corners>(photo.corners ?? inset(photo.width, photo.height));
  const [info, setInfo] = useState<string>(c.loading);
  const [active, setActive] = useState<number | null>(null);
  const [dragging, setDragging] = useState<{ index: number; pointerId: number; dx: number; dy: number } | null>(null);
  const [width, setWidth] = useState(input.widthCm ? String(input.widthCm).replace(".", ",") : "");
  const [height, setHeight] = useState(input.heightCm ? String(input.heightCm).replace(".", ",") : "");
  const [adjust, setAdjust] = useState<LightAdjust>(photo.adjust ?? NO_ADJUST);
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Display pixels per original pixel.
  const k = display.width / photo.width;
  const sizeCm = useMemo(() => {
    const w = parse(width), h = parse(height);
    return w && h ? { width: w, height: h } : null;
  }, [width, height]);
  const measured = estimateAspect(corners, photo.width, photo.height);
  const aspect = sizeCm ? sizeCm.width / sizeCm.height : measured;

  const fit = useCallback(() => {
    const box = stage.current;
    const img = image.current;
    if (!box || !img || !img.naturalWidth) return;
    // The stage's padding is the room the handles need around the photo, so the photo fits inside it.
    const style = getComputedStyle(box);
    const room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // Tall enough to work with, short enough that the whole stage shows at once between the bars a phone keeps
    // at the bottom (the tabs and the save buttons, about 170 px) and with its own padding.
    const bars = window.innerWidth < 900 ? 170 : 40;
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const tall = Math.max(160, Math.min(window.innerHeight - bars - padding, window.innerHeight * 0.75));
    const scale = Math.min(room / photo.width, tall / photo.height);
    setDisplay({ width: Math.floor(photo.width * scale), height: Math.floor(photo.height * scale) });
  }, [photo.width, photo.height]);

  // Fits again whenever the stage changes size: a turned phone, a resized window, the side panel moving below.
  useEffect(() => {
    const box = stage.current;
    if (!box) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [fit]);

  /** Looks for the painting's edges in a small copy of the photo. */
  const suggest = useCallback(() => {
    const img = image.current;
    if (!img) return;
    setInfo(c.finding);
    setTimeout(() => {
      const scale = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const found = findCorners({ data: context.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height, channels: 4 });
      const toOriginal = photo.width / canvas.width;
      if (found) {
        setCorners(found.corners.map((p) => ({ x: p.x * toOriginal, y: p.y * toOriginal })) as Corners);
        setInfo(c.suggested);
      } else {
        setInfo(c.notFound);
      }
    }, 30);
  }, [photo.width]);

  const handledLoad = useRef(false);
  function onLoad() {
    if (handledLoad.current) return;
    handledLoad.current = true;
    const img = image.current!;
    // The straightened preview samples a copy of at most 1200 px.
    const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    source.current = { data: context.getImageData(0, 0, canvas.width, canvas.height), scale: canvas.width / photo.width };
    setLoaded(true);
    fit();
    if (photo.corners) setInfo(c.kept);
    else suggest();
  }

  // A photo the browser already had can finish loading before React listens for it; then its load is played again.
  useEffect(() => {
    const img = image.current;
    if (img && img.complete && img.naturalWidth > 0 && !handledLoad.current) img.dispatchEvent(new Event("load"));
  }, []);

  // The straightened picture, redrawn on the next frame whenever corners, size or light change.
  useEffect(() => {
    if (!loaded) return;
    const frame = requestAnimationFrame(() => {
      const canvas = preview.current;
      const src = source.current;
      if (!canvas || !src) return;
      const box = canvas.parentElement!.clientWidth || 320;
      let w = Math.min(box, 520);
      let h = Math.round(w / aspect);
      if (h > 460) {
        h = 460;
        w = Math.round(h * aspect);
      }
      canvas.width = Math.max(1, w);
      canvas.height = Math.max(1, h);
      const map = squareToQuad(corners.map((p) => ({ x: p.x * src.scale, y: p.y * src.scale })) as Corners);
      const out = new ImageData(canvas.width, canvas.height);
      const { data: from, width: sw, height: sh } = src.data;
      for (let j = 0; j < canvas.height; j++) {
        for (let i = 0; i < canvas.width; i++) {
          const [x, y] = map((i + 0.5) / canvas.width, (j + 0.5) / canvas.height);
          const xi = Math.min(sw - 1, Math.max(0, Math.round(x - 0.5)));
          const yi = Math.min(sh - 1, Math.max(0, Math.round(y - 0.5)));
          const s = (yi * sw + xi) * 4, o = (j * canvas.width + i) * 4;
          out.data[o] = from[s]!;
          out.data[o + 1] = from[s + 1]!;
          out.data[o + 2] = from[s + 2]!;
          out.data[o + 3] = 255;
        }
      }
      applyAdjust(out.data, 4, adjust);
      canvas.getContext("2d")!.putImageData(out, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [loaded, corners, aspect, adjust, display.width]);

  // The magnifier: what is under the active corner, a few times larger, with the corner's two edges.
  useEffect(() => {
    const canvas = magnifier.current;
    const img = image.current;
    if (active === null || !canvas || !img || !k) return;
    const context = canvas.getContext("2d")!;
    const ratioPx = window.devicePixelRatio || 1;
    canvas.width = MAGNIFIER * ratioPx;
    canvas.height = MAGNIFIER * ratioPx;
    context.setTransform(ratioPx, 0, 0, ratioPx, 0, 0);
    const p = corners[active]!;
    // Original pixels shown across the magnifier.
    const span = MAGNIFIER / (k * ZOOM);
    const toNatural = img.naturalWidth / photo.width;
    context.fillStyle = "#2a2622";
    context.fillRect(0, 0, MAGNIFIER, MAGNIFIER);
    context.drawImage(img, (p.x - span / 2) * toNatural, (p.y - span / 2) * toNatural, span * toNatural, span * toNatural, 0, 0, MAGNIFIER, MAGNIFIER);
    const at = (q: Point) => [(q.x - p.x) * k * ZOOM + MAGNIFIER / 2, (q.y - p.y) * k * ZOOM + MAGNIFIER / 2] as const;
    context.lineWidth = 2;
    context.strokeStyle = "rgba(255,255,255,0.95)";
    context.shadowColor = "rgba(0,0,0,0.6)";
    context.shadowBlur = 2;
    for (const neighbour of [corners[(active + 3) % 4]!, corners[(active + 1) % 4]!]) {
      const [x, y] = at(neighbour);
      context.beginPath();
      context.moveTo(MAGNIFIER / 2, MAGNIFIER / 2);
      context.lineTo(x, y);
      context.stroke();
    }
    context.shadowBlur = 0;
    context.strokeStyle = "#ff5a2a";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(MAGNIFIER / 2 - 12, MAGNIFIER / 2);
    context.lineTo(MAGNIFIER / 2 + 12, MAGNIFIER / 2);
    context.moveTo(MAGNIFIER / 2, MAGNIFIER / 2 - 12);
    context.lineTo(MAGNIFIER / 2, MAGNIFIER / 2 + 12);
    context.stroke();
  }, [active, corners, k, photo.width]);

  const clampPoint = (x: number, y: number): Point => ({ x: Math.min(photo.width, Math.max(0, x)), y: Math.min(photo.height, Math.max(0, y)) });
  const place = (index: number, point: Point) => setCorners((all) => all.map((q, i) => (i === index ? point : q)) as Corners);

  function down(event: PointerEvent<HTMLButtonElement>, index: number) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = image.current!.getBoundingClientRect();
    const p = corners[index]!;
    setDragging({ index, pointerId: event.pointerId, dx: event.clientX - box.left - p.x * k, dy: event.clientY - box.top - p.y * k });
    setActive(index);
  }
  function moveTo(event: PointerEvent<HTMLButtonElement>) {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const box = image.current!.getBoundingClientRect();
    place(dragging.index, clampPoint((event.clientX - box.left - dragging.dx) / k, (event.clientY - box.top - dragging.dy) / k));
  }
  function up(event: PointerEvent<HTMLButtonElement>) {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    setDragging(null);
    if (event.pointerType !== "mouse") setActive(null);
  }
  function key(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    // One step is one screen pixel; with Shift, ten.
    const amount = (event.shiftKey ? 10 : 1) / k;
    const p = corners[index]!;
    place(index, clampPoint(p.x + step[0] * amount, p.y + step[1] * amount));
    setActive(index);
  }

  const warnings: string[] = [];
  if (sizeCm && shapeMismatch(corners, photo.width, photo.height, sizeCm.width, sizeCm.height) > SHAPE_WARNING) {
    warnings.push(c.shapeOff(ratio(measured), formatSize(sizeCm.width, sizeCm.height)));
  }
  if (!sizeCm) warnings.push(c.shapeNoSize(ratio(measured)));
  const edge = 0.004 * Math.max(photo.width, photo.height);
  const isWhole = corners.every((p, i) => Math.abs(p.x - whole(photo.width, photo.height)[i]!.x) < 1 && Math.abs(p.y - whole(photo.width, photo.height)[i]!.y) < 1);
  if (!isWhole && corners.some((p) => p.x < edge || p.y < edge || p.x > photo.width - edge || p.y > photo.height - edge)) warnings.push(c.atEdge);

  async function apply() {
    setWorking(true);
    setProblem(null);
    const sizeChanged = (sizeCm?.width ?? null) !== (input.widthCm ?? null) || (sizeCm?.height ?? null) !== (input.heightCm ?? null);
    if (sizeChanged && sizeCm) {
      const saved = await saveArtworkEditsAction(artworkId, revision, { ...input, widthCm: sizeCm.width, heightCm: sizeCm.height }).catch(() => null);
      if (!saved?.ok) {
        setWorking(false);
        setProblem(saved && !saved.ok && saved.problem === "conflict" ? t.studio.saving.conflict : c.failed);
        return;
      }
    }
    const rounded = corners.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
    const result = await recropPhotoAction(artworkId, photo.id, isWhole ? null : rounded, sizeCm, adjust).catch(() => null);
    if (!result?.ok) {
      setWorking(false);
      setProblem(result && !result.ok && result.message ? result.message : c.failed);
      return;
    }
    router.push(`/hallinta/teokset/${artworkId}?viesti=${published ? "suoristettuOdottaa" : "suoristettu"}`);
  }

  const points = corners.map((p) => `${p.x * k},${p.y * k}`).join(" ");
  const activePoint = active !== null ? corners[active]! : null;
  const magnifierAt = activePoint
    ? (() => {
        const x = activePoint.x * k, y = activePoint.y * k;
        // Above the finger, so the finger doesn't hide it; below when there is no room above.
        const top = y - MAGNIFIER - 56 < -20 ? y + 56 : y - MAGNIFIER - 56;
        const left = Math.min(Math.max(x - MAGNIFIER / 2, -10), display.width - MAGNIFIER + 10);
        return { top, left };
      })()
    : null;

  return (
    <div className={styles.crop}>
      <div className={styles.work}>
        <div className={styles.stageWrap}>
          <p className={styles.info} aria-live="polite">
            {info}
          </p>
          <div ref={stage} className={styles.stage}>
            <div className={styles.canvas} style={{ width: display.width || "100%", height: display.height || "auto" }}>
              {/* The original, smaller: her photo, shown only here in the CMS. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={image}
                src={`/api/hallinta/kuvat/${photo.id}/alkuperainen`}
                alt={c.original}
                className={styles.photo}
                onLoad={onLoad}
                draggable={false}
                style={{ width: display.width || "100%", height: display.height || "auto" }}
              />
              {loaded && k ? (
                <>
                  <svg className={styles.overlay} width={display.width} height={display.height} aria-hidden="true">
                    <path d={`M0 0H${display.width}V${display.height}H0Z M${points.replace(/ /g, " L")}Z`} fillRule="evenodd" className={styles.shade} />
                    <polygon points={points} className={styles.outlineDark} />
                    <polygon points={points} className={styles.outline} />
                  </svg>
                  {corners.map((p, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`${styles.handle} ${active === index ? styles.handleActive : ""}`}
                      style={{ left: p.x * k, top: p.y * k }}
                      aria-label={NAMES[index]}
                      aria-describedby="kulmat-ohje"
                      onPointerDown={(event) => down(event, index)}
                      onPointerMove={moveTo}
                      onPointerUp={up}
                      onPointerCancel={up}
                      onKeyDown={(event) => key(event, index)}
                      onFocus={() => setActive(index)}
                      onBlur={() => setActive((current) => (current === index && !dragging ? null : current))}
                    >
                      <span className={styles.dot} />
                    </button>
                  ))}
                  {magnifierAt ? (
                    <canvas
                      ref={magnifier}
                      className={`${styles.magnifier} ${reduceMotion() ? "" : styles.magnifierIn}`}
                      style={{ width: MAGNIFIER, height: MAGNIFIER, ...magnifierAt }}
                      aria-label={c.magnifier}
                      role="img"
                    />
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
          <p id="kulmat-ohje" className="hint">
            {c.lead} <span className={styles.keys}>{c.keys}</span>
          </p>
          <div className={styles.buttonRow}>
            <button type="button" onClick={suggest} disabled={!loaded}>
              <Icon name="star" size={18} />
              {c.suggest}
            </button>
            <button type="button" className="quiet" onClick={() => setCorners(whole(photo.width, photo.height))} disabled={!loaded}>
              {c.whole}
            </button>
          </div>
          {input.frame ? <p className={styles.framed}>{c.framed}</p> : null}
        </div>

        <aside className={styles.side}>
          <fieldset className={styles.size}>
            <legend>{c.size}</legend>
            <p className="hint">{c.sizeHint}</p>
            <div className={styles.sizeRow}>
              <label>
                {t.studio.editor.width}
                <span className={styles.withSuffix}>
                  <input value={width} inputMode="decimal" onChange={(event) => setWidth(event.target.value)} />
                  {t.studio.editor.cm}
                </span>
              </label>
              <span aria-hidden="true" className={styles.times}>
                ×
              </span>
              <label>
                {t.studio.editor.height}
                <span className={styles.withSuffix}>
                  <input value={height} inputMode="decimal" onChange={(event) => setHeight(event.target.value)} />
                  {t.studio.editor.cm}
                </span>
              </label>
            </div>
          </fieldset>

          {warnings.map((warning) => (
            <p key={warning} className={styles.warning}>
              <Icon name="alert" size={20} />
              <span>{warning}</span>
            </p>
          ))}

          <figure className={styles.previewBox}>
            <figcaption>
              <strong>{c.preview}</strong> <span className="hint">{c.previewHint}</span>
            </figcaption>
            <div className={styles.previewMat}>
              <canvas ref={preview} className={styles.preview} role="img" aria-label={c.preview} />
            </div>
          </figure>

          <details className={styles.light}>
            <summary>{c.light}</summary>
            <p className="hint">{c.lightHint}</p>
            <label className={styles.slider}>
              {c.brightness}
              <input type="range" min={-1} max={1} step={0.05} value={adjust.brightness} onChange={(event) => setAdjust({ ...adjust, brightness: Number(event.target.value) })} />
              <span className={styles.ends}>
                <span>{c.darker}</span>
                <span>{c.lighter}</span>
              </span>
            </label>
            <label className={styles.slider}>
              {c.warmth}
              <input type="range" min={-1} max={1} step={0.05} value={adjust.warmth} onChange={(event) => setAdjust({ ...adjust, warmth: Number(event.target.value) })} />
              <span className={styles.ends}>
                <span>{c.cooler}</span>
                <span>{c.warmer}</span>
              </span>
            </label>
            <button type="button" className="quiet" onClick={() => setAdjust(NO_ADJUST)}>
              {c.resetLight}
            </button>
          </details>

          {problem ? (
            <p role="alert" className="alert">
              {problem}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button type="button" className="primary" onClick={apply} disabled={!loaded || working}>
              <Icon name="check" />
              {working ? c.applying : c.apply}
            </button>
            <button type="button" onClick={() => router.push(`/hallinta/teokset/${artworkId}`)} disabled={working}>
              {c.cancel}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
