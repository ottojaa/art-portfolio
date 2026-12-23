"use client";

// The panel's controls: colour swatches, a slider with its value, a point picked by tapping a picture, and a group of
// settings that opens, sums itself up and can go back to its defaults. Every control has a real label, a target of
// at least 44 px and a visible focus.
import { useId, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import type { CmsPicture } from "@/lib/artworks/cms-view";
import { te } from "@/lib/labels";
import { tone } from "@/lib/site/colour";
import { ArtworkPicture } from "../artwork-picture";
import { Icon } from "../icons";
import styles from "./builder.module.css";

const b = te.builder;

export interface Swatch {
  value: string;
  name: string;
  /** The colour shown; for the automatic choice, the colour it would be now, if known. */
  hex: string | null;
  /** The automatic choice: marked with an A, as its colour can be the same as another one's. */
  auto?: boolean;
}

/** A choice of colour, as round swatches. */
export function Swatches({ label, value, options, onChange, note }: { label: string; value: string; options: Swatch[]; onChange: (value: string) => void; note?: string }) {
  const name = useId();
  const current = options.find((o) => o.value === value);
  return (
    <fieldset className={styles.control}>
      <legend className={styles.label}>
        {label}
        {current ? <span className={styles.value}>{current.name}</span> : null}
      </legend>
      <div className={styles.swatches}>
        {options.map((o) => (
          <label key={o.value} className={styles.swatch} title={o.name}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} aria-label={o.name} />
            <span style={{ background: o.hex ?? "repeating-linear-gradient(45deg,#e7e1d7 0 6px,#f6f2eb 6px 12px)" }} data-tone={o.hex ? tone(o.hex) : "light"}>
              {o.auto ? "A" : ""}
            </span>
          </label>
        ))}
      </div>
      {note ? <p className="hint">{note}</p> : null}
    </fieldset>
  );
}

/** A number on a slider, with its value written beside it. */
export function Slider({ label, value, min, max, step, unit, onChange, format }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (value: number) => void; format?: (value: number) => string }) {
  const id = useId();
  const shown = format ? format(value) : `${String(value).replace(".", ",")}${unit}`;
  return (
    <div className={styles.control}>
      <label htmlFor={id} className={styles.label}>
        {label}
        <output htmlFor={id} className={styles.value}>
          {shown}
        </output>
      </label>
      <input id={id} className={styles.range} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={shown} />
    </div>
  );
}

/** A point in a picture, picked by tapping it, or with the arrow keys. In %, from the top left. */
export function PointPicker({ label, hint, picture, value, onChange }: { label: string; hint: string; picture: CmsPicture | null; value: { x: number; y: number }; onChange: (point: { x: number; y: number }) => void }) {
  const id = useId();
  const pick = (event: MouseEvent<HTMLButtonElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
    onChange({ x: clamp(((event.clientX - r.left) / r.width) * 100), y: clamp(((event.clientY - r.top) / r.height) * 100) });
  };
  const keys = (event: KeyboardEvent<HTMLButtonElement>) => {
    const by = event.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onChange({ x: Math.max(0, Math.min(100, value.x + move[0])), y: Math.max(0, Math.min(100, value.y + move[1])) });
  };
  return (
    <div className={styles.control}>
      <span className={styles.label} id={`${id}-l`}>
        {label}
        <span className={styles.value}>
          {value.x} % · {value.y} %
        </span>
      </span>
      <p className="hint" id={`${id}-h`}>
        {hint}
      </p>
      <button
        type="button"
        className={styles.point}
        onClick={pick}
        onKeyDown={keys}
        aria-labelledby={`${id}-l`}
        aria-describedby={`${id}-h ${id}-v`}
        style={picture ? { aspectRatio: `${picture.width} / ${picture.height}` } : undefined}
      >
        {picture ? <ArtworkPicture picture={picture} sizes="320px" className={styles.pointPicture} /> : null}
        <span className={styles.dot} style={{ left: `${value.x}%`, top: `${value.y}%` }} aria-hidden="true" />
      </button>
      <span id={`${id}-v`} className="visually-hidden">
        {b.hero.pointLabel(value.x, value.y)}
      </span>
    </div>
  );
}

/** A switch with its words. */
export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={styles.switch}>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={styles.track} aria-hidden="true" />
      <span>
        {label}
        {hint ? <span className={`hint ${styles.switchHint}`}>{hint}</span> : null}
      </span>
    </label>
  );
}

/** A group of settings: opens and closes, says what it holds, and can go back to its defaults. */
export function Group({ title, summary, children, onReset, open: startOpen = false, id }: { title: string; summary?: string; children: ReactNode; onReset?: () => void; open?: boolean; id?: string }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details className={styles.group} open={open} onToggle={(e) => setOpen(e.currentTarget.open)} id={id}>
      <summary className={styles.groupHead}>
        <span className={styles.groupTitle}>{title}</span>
        {summary ? <span className={styles.groupValue}>{summary}</span> : null}
        <Icon name="down" size={18} className={styles.chevron} />
      </summary>
      <div className={styles.groupBody}>
        {children}
        {onReset ? (
          <button type="button" className={`quiet ${styles.reset}`} onClick={onReset}>
            <Icon name="restore" size={18} />
            {b.reset}
          </button>
        ) : null}
      </div>
    </details>
  );
}
