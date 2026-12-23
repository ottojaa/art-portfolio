"use client";

// What the page editor and the look share: the page in its frame beside the panel (a sheet over the page on a
// phone), the line that says whether it is saved, undo and redo, the conflict choice, the versions and Julkaise.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { EditorMessage, FrameMessage } from "@/components/preview/protocol";
import { formatDateTime } from "@/lib/format";
import { t, te } from "@/lib/labels";
import { ConfirmDialog } from "../confirm-dialog";
import { Icon } from "../icons";
import type { SaveStatus } from "../editor/use-autosave";
import styles from "./builder.module.css";

const b = te.builder;
const s = t.studio.saving;
const time = (date: Date) => new Intl.DateTimeFormat("fi-FI", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" }).format(date);

/** The page itself, in a frame, kept in step with the editor's unsaved state. */
export function PageFrame({ src, message, onSelect, width }: { src: string; message: Omit<EditorMessage, "to">; onSelect?: (id: string) => void; width?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const latest = useRef(message);
  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });
  const post = () => frame.current?.contentWindow?.postMessage({ to: "frame", ...latest.current } satisfies EditorMessage, location.origin);
  useEffect(() => {
    latest.current = message;
    if (ready.current) post();
  }, [message]);
  useEffect(() => {
    const onMessage = (event: MessageEvent<FrameMessage>) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow || event.data?.to !== "editor") return;
      if (event.data.type === "ready") {
        ready.current = true;
        post();
      } else if (event.data.type === "select") select.current?.(event.data.id);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  // A new address loads a new page in the frame, which says when it is ready again.
  useEffect(() => {
    ready.current = false;
  }, [src]);
  return <iframe ref={frame} className={styles.frame} src={src} title={b.frameTitle} style={width ? { width, maxWidth: "100%" } : undefined} />;
}

type SheetSize = "low" | "half" | "high";
const SHEET: Record<SheetSize, string> = { low: "9rem", half: "52dvh", high: "88dvh" };

/**
 * The editor's screen: the page, and the panel beside it from 900 px. On a phone the panel is a sheet over the
 * bottom of the page: drag its handle, or use its buttons, to make it smaller or bigger.
 */
// The dialogs go in `overlays`, inside the .cms element, so the CMS's look reaches them.
export function EditorLayout({ frame, head, children, label, overlays }: { frame: ReactNode; head: ReactNode; children: ReactNode; label: string; overlays?: ReactNode }) {
  const [size, setSize] = useState<SheetSize>("half");
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; h: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const sizes: SheetSize[] = ["low", "half", "high"];
  const step = (by: number) => setSize(sizes[Math.max(0, Math.min(2, sizes.indexOf(size) + by))]!);
  const onDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    start.current = { y: event.clientY, h: panel.current?.getBoundingClientRect().height ?? 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!start.current) return;
    const moved = start.current.y - event.clientY;
    if (Math.abs(moved) > 6) setDrag(Math.max(96, Math.min(innerHeight * 0.92, start.current.h + moved)));
  };
  const onUp = () => {
    const started = start.current;
    start.current = null;
    if (drag === null || !started) return;
    // Snap to the nearest of the three sizes.
    const share = drag / innerHeight;
    setSize(share < 0.3 ? "low" : share < 0.7 ? "half" : "high");
    setDrag(null);
  };
  return (
    <div className={`cms ${styles.editor}`} style={{ "--sheet": drag !== null ? `${drag}px` : SHEET[size] } as React.CSSProperties} data-sheet={size}>
      <div className={styles.stage}>{frame}</div>
      <section ref={panel} className={styles.panel} aria-label={label}>
        <div className={styles.handleRow}>
          <button
            type="button"
            className={styles.handle}
            aria-label={b.sheetHandle}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onClick={() => drag === null && setSize(size === "low" ? "half" : size === "half" ? "high" : "low")}
          >
            <span aria-hidden="true" />
          </button>
          <button type="button" className="quiet" onClick={() => step(-1)} disabled={size === "low"} aria-label={b.sheetSmaller}>
            <Icon name="down" size={20} />
          </button>
          <button type="button" className="quiet" onClick={() => step(1)} disabled={size === "high"} aria-label={b.sheetBigger}>
            <Icon name="up" size={20} />
          </button>
        </div>
        <header className={styles.panelHead}>{head}</header>
        <div className={styles.panelBody}>{children}</div>
      </section>
      {overlays}
    </div>
  );
}

export interface SaveState {
  status: SaveStatus;
  savedAt: Date | null;
  restored: boolean;
  otherTab: boolean;
}

/** Whether her work is saved, in a sentence or two. */
export function saveLine(form: SaveState, waiting: boolean, texts = { restored: s.restored, otherTab: s.otherTab }) {
  const first =
    form.status === "saving"
      ? s.saving
      : form.status === "dirty"
        ? s.unsaved
        : form.status === "offline"
          ? s.offline
          : form.status === "invalid"
            ? s.invalid
            : form.status === "conflict"
              ? ""
              : form.savedAt
                ? waiting
                  ? s.savedPending(time(form.savedAt))
                  : s.saved(time(form.savedAt))
                : "";
  return [first, form.restored ? texts.restored : "", form.otherTab && form.status === "saved" ? texts.otherTab : ""]
    .filter(Boolean)
    .map((part, i, all) => (i < all.length - 1 && !/[.…!?]$/.test(part) ? `${part}.` : part))
    .join(" ");
}

export function SaveLine({ form, waiting, className }: { form: SaveState; waiting: boolean; className?: string }) {
  const texts = { restored: b.restoredLocal, otherTab: b.otherTab };
  const line = saveLine(form, waiting, texts);
  // The phone's sheet has room for one short line: that it is saved. Julkaise is right above it.
  const short = saveLine(form, false, texts);
  return (
    <p className={`${styles.saveLine} ${className ?? ""}`} role="status" aria-live="polite" data-state={form.status}>
      {form.status === "offline" ? <Icon name="wifiOff" size={18} /> : form.status === "saved" && form.savedAt ? <Icon name="check" size={18} /> : null}
      {line === short ? (
        line ? <span>{line}</span> : null
      ) : (
        <>
          <span className={styles.narrowHidden}>{line}</span>
          <span className={styles.narrowOnly}>{short}</span>
        </>
      )}
    </p>
  );
}

/** After another window saved over hers: she chooses, in plain words, and nothing is lost until she does. */
export function ConflictChoice({ onKeepMine, onShowSaved }: { onKeepMine: () => void; onShowSaved: () => void }) {
  return (
    <div className={styles.conflict} role="alert">
      <p>
        <strong>{b.conflictTitle}</strong> {s.conflictHint}
      </p>
      <div className={styles.row}>
        <button type="button" className="primary" onClick={onKeepMine}>
          {s.keepMine}
        </button>
        <button type="button" onClick={onShowSaved}>
          {s.showSaved}
        </button>
      </div>
    </div>
  );
}

/** Undo and redo, with the step each would take named for screen readers and in a tooltip. */
export function UndoRedo({ history, announce }: { history: { undo: () => string | null; redo: () => string | null; undoLabel: string | null; redoLabel: string | null }; announce: (text: string) => void }) {
  const undo = useCallback(() => {
    const label = history.undo();
    announce(label ? b.undone(label) : b.nothingToUndo);
  }, [history, announce]);
  const redo = useCallback(() => {
    const label = history.redo();
    if (label) announce(b.redone(label));
  }, [history, announce]);
  // Ctrl or Cmd + Z (and Shift, or Ctrl + Y, to redo), except inside a text field, where the browser undoes typing.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable]")) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === "z" && event.shiftKey) || key === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);
  // The name says what would be undone, so a screen reader hears it and the button can shrink to its icon on a phone.
  const undoName = history.undoLabel ? `${b.undo}: ${history.undoLabel}` : b.undo;
  const redoName = history.redoLabel ? `${b.redo}: ${history.redoLabel}` : b.redo;
  return (
    <>
      <button type="button" className="quiet" onClick={undo} disabled={!history.undoLabel} aria-label={undoName} title={undoName}>
        <Icon name="undo" size={20} />
        <span className={styles.narrowHidden} aria-hidden="true">
          {b.undo}
        </span>
      </button>
      <button type="button" className="quiet" onClick={redo} disabled={!history.redoLabel} aria-label={redoName} title={redoName}>
        <Icon name="redo" size={20} />
      </button>
    </>
  );
}

/** The editor's top line: back, the name, and the actions. */
export function EditorHead({ back, backLabel, title, primary, actions, status }: { back: string; backLabel: string; title: string; primary: ReactNode; actions: ReactNode; status: ReactNode }) {
  return (
    <>
      <div className={styles.titleRow}>
        <Link href={back} className={styles.back} aria-label={`${b.back}: ${backLabel}`}>
          <Icon name="left" size={20} />
        </Link>
        <h1 className={styles.docTitle}>{title}</h1>
        {primary}
      </div>
      <div className={styles.actions}>{actions}</div>
      {status}
    </>
  );
}

/** Before Julkaise: what will change, in a few plain words. `extra` is an optional choice under the list. */
export function PublishDialog({ open, lines, extra, busy, onConfirm, onCancel }: { open: boolean; lines: string[]; extra?: ReactNode; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const p = b.publish;
  return (
    <ConfirmDialog open={open} title={p.title} confirm={busy ? p.busy : p.confirm} cancel={b.cancel} busy={busy} onConfirm={onConfirm} onCancel={onCancel}>
      <p>{p.lead}</p>
      <ul className={styles.changes}>
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      {extra}
    </ConfirmDialog>
  );
}

export interface VersionEntry {
  id: string;
  number: number;
  published_at: Date;
  content: unknown;
}

/** Every published version: look at one on the page, or bring it back as the draft. */
export function VersionList({ versions, liveId, looking, onLook, onRestore }: { versions: VersionEntry[]; liveId: string | null; looking: string | null; onLook: (v: VersionEntry | null) => void; onRestore: (v: VersionEntry) => void }) {
  const v = b.versions;
  if (!versions.length) return <p className="hint">{v.none}</p>;
  return (
    <>
      <p className="hint">{v.lead}</p>
      <ol className={styles.versions}>
        {versions.map((version) => (
          <li key={version.id} data-looking={looking === version.id || undefined}>
            <span>
              {v.item(version.number, formatDateTime(version.published_at))}
              {version.id === liveId ? <span className={styles.badge}>{v.live}</span> : null}
            </span>
            <span className={styles.row}>
              <button type="button" className="quiet" aria-pressed={looking === version.id} onClick={() => onLook(looking === version.id ? null : version)}>
                <Icon name="eye" size={18} />
                {v.look}
              </button>
              <button type="button" className="quiet" onClick={() => onRestore(version)}>
                <Icon name="restore" size={18} />
                {v.restore}
              </button>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
