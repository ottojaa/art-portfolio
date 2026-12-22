"use client";

// Choosing works for a section: the chosen ones as small pictures in their order (move and remove them), and a
// searchable sheet of every published work to pick from, within the section's limits. A chosen work that is no
// longer public stays listed, marked, so she sees why it has gone from the page; the page itself just leaves it out.
import { useEffect, useId, useRef, useState } from "react";
import { te } from "@/lib/labels";
import type { PublicArtworkCard } from "@/lib/public/types";
import { ArtworkPicture } from "../artwork-picture";
import { Icon } from "../icons";
import styles from "./builder.module.css";

const p = te.builder.picker;

function matches(work: PublicArtworkCard, query: string) {
  const hay = `${work.title} ${work.year ?? ""}`.toLocaleLowerCase("fi");
  return query
    .toLocaleLowerCase("fi")
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

interface Props {
  label: string;
  ids: string[];
  /** Fewer than this are topped up with the newest works on the page. */
  min: number;
  max: number;
  /** How many of the newest the page shows when none is chosen, if not `min`. */
  whenNone?: number;
  works: PublicArtworkCard[];
  onChange: (ids: string[]) => void;
}

export function WorkPicker({ label, ids, min, max, whenNone = min, works, onChange }: Props) {
  const one = max === 1;
  const [open, setOpen] = useState(false);
  const byId = new Map(works.map((w) => [w.id, w]));
  const gone = ids.filter((id) => !byId.has(id));
  const labelId = useId();
  const status =
    ids.length === 0
      ? one
        ? p.newestOne
        : p.newestMany(whenNone)
      : !one && ids.length - gone.length < min
        ? p.topUp(min)
        : "";
  const move = (from: number, by: number) => {
    const next = [...ids];
    const [id] = next.splice(from, 1);
    next.splice(from + by, 0, id!);
    onChange(next);
  };
  return (
    <div className={styles.control} role="group" aria-labelledby={labelId}>
      <span className={styles.label} id={labelId}>
        {label}
        {!one ? <span className={styles.value}>{min > 1 ? p.range(min, max) : p.upTo(max)}</span> : null}
      </span>
      {ids.length ? (
        <ol className={styles.chosen}>
          {ids.map((id, i) => {
            const work = byId.get(id);
            const title = work?.title ?? "?";
            return (
              <li key={id} className={work ? undefined : styles.gone}>
                <span className={styles.thumb}>{work?.picture ? <ArtworkPicture picture={work.picture} sizes="64px" fit /> : <Icon name="alert" />}</span>
                <span className={styles.chosenText}>
                  <span>{work ? title : p.gone}</span>
                  {work?.year ? <span className="hint">{work.year}</span> : null}
                </span>
                {!one && i > 0 ? (
                  <button type="button" className="quiet" onClick={() => move(i, -1)} aria-label={p.moveLeft(title)}>
                    <Icon name="up" size={18} />
                  </button>
                ) : null}
                {!one && i < ids.length - 1 ? (
                  <button type="button" className="quiet" onClick={() => move(i, 1)} aria-label={p.moveRight(title)}>
                    <Icon name="down" size={18} />
                  </button>
                ) : null}
                <button type="button" className="quiet" onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={p.removeOne(title)}>
                  <Icon name="close" size={18} />
                </button>
              </li>
            );
          })}
        </ol>
      ) : null}
      {status ? <p className="hint">{status}</p> : null}
      {gone.length ? (
        <p className={styles.warn} role="note">
          <Icon name="alert" size={18} /> {p.goneNote(gone.length)}
        </p>
      ) : null}
      <button type="button" onClick={() => setOpen(true)} className={styles.pickButton}>
        <Icon name={one ? "image" : "plus"} size={20} />
        {one ? (ids.length ? p.change : p.chooseOne) : ids.length ? p.add : p.choose}
      </button>
      <PickerSheet
        open={open}
        one={one}
        max={max}
        ids={ids}
        works={works}
        onClose={() => setOpen(false)}
        onChange={(next) => {
          onChange(next);
          if (one) setOpen(false);
        }}
      />
    </div>
  );
}

function PickerSheet({ open, one, max, ids, works, onClose, onChange }: { open: boolean; one: boolean; max: number; ids: string[]; works: PublicArtworkCard[]; onClose: () => void; onChange: (ids: string[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [full, setFull] = useState(false);
  const titleId = useId();
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      search.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  const shown = works.filter((w) => matches(w, query.trim()));
  const toggle = (id: string) => {
    if (one) return onChange([id]);
    if (ids.includes(id)) return onChange(ids.filter((x) => x !== id));
    if (ids.length >= max) return setFull(true);
    setFull(false);
    onChange([...ids, id]);
  };
  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className={styles.sheetHead}>
        <h2 id={titleId}>{one ? p.titleOne : p.title}</h2>
        {!one ? <span className="hint">{p.selected(ids.length)} · {p.upTo(max)}</span> : null}
        <button type="button" className="primary" onClick={onClose}>
          {p.done}
        </button>
      </header>
      <label className={styles.search}>
        <Icon name="search" size={20} />
        <span className="visually-hidden">{p.search}</span>
        <input ref={search} type="search" value={query} placeholder={p.search} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <p className="hint">{p.onlyPublished}</p>
      {full ? (
        <p className={styles.warn} role="alert">
          {p.tooMany(max)}
        </p>
      ) : null}
      {works.length === 0 ? <p>{p.noWorks}</p> : shown.length === 0 ? <p>{p.none}</p> : null}
      <ul className={styles.pickGrid}>
        {shown.map((work) => {
          const chosen = ids.includes(work.id);
          const place = ids.indexOf(work.id) + 1;
          return (
            <li key={work.id}>
              <button type="button" className={styles.pickTile} aria-pressed={chosen} onClick={() => toggle(work.id)}>
                <span className={styles.pickPicture}>{work.picture ? <ArtworkPicture picture={work.picture} sizes="160px" fit /> : <Icon name="image" />}</span>
                <span className={styles.pickTitle}>
                  {work.title}
                  {work.year ? <span className="hint"> {work.year}</span> : null}
                </span>
                {chosen ? <span className={styles.pickMark}>{one ? <Icon name="check" size={18} /> : place}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
