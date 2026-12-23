"use client";

// The page's sections as a list: tap one to edit it, drag its handle (or Space and the arrows) to move it, the
// arrow buttons on a phone, and copy, hide or remove from its menu. And the picker that adds a new one.
import { useEffect, useId, useRef } from "react";
import { blockDefinitions } from "@/blocks";
import type { StoredBlock } from "@/lib/documents/content";
import { blockName } from "@/lib/documents/changes";
import { te } from "@/lib/labels";
import { Icon } from "../icons";
import { SECTION_THUMBS } from "./thumbs";
import { useSortable } from "./use-sortable";
import styles from "./builder.module.css";

const b = te.builder;
const typeName = (type: string) => (b.types as Record<string, { name: string; about: string }>)[type];

export interface SectionActions {
  select: (id: string) => void;
  move: (order: string[], id: string) => void;
  copy: (id: string) => void;
  toggleHidden: (id: string) => void;
  remove: (id: string) => void;
}

interface SectionListProps {
  blocks: StoredBlock[];
  selected: string | null;
  /** Sections the page leaves out until there are more works. */
  resting?: ReadonlySet<string>;
  actions: SectionActions;
}

export function SectionList({ blocks, selected, resting, actions }: SectionListProps) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const name = (id: string) => (byId.get(id) ? blockName(byId.get(id)!) : "");
  const sortable = useSortable({
    ids: blocks.map((block) => block.id),
    name,
    onDrop: actions.move,
    texts: { lifted: b.lifted, moved: b.movedTo, dropped: b.dropped, cancelled: b.moveCancelled }
  });
  const hintId = useId();
  if (!blocks.length) return <p className="hint">{b.noSections}</p>;
  const order = sortable.order;
  return (
    <>
      <p id={hintId} className="visually-hidden">
        {b.handleHint}
      </p>
      <ol className={styles.sections}>
        {order.map((id, index) => {
          const block = byId.get(id);
          if (!block) return null;
          const label = name(id);
          return (
            <li
              key={id}
              ref={sortable.item(id)}
              className={styles.sectionRow}
              data-selected={selected === id || undefined}
              data-moving={sortable.movingId === id || undefined}
              data-hidden={block.hidden || undefined}
            >
              <button type="button" className={styles.grip} aria-label={b.handle(label)} aria-describedby={hintId} {...sortable.handle(id)}>
                <Icon name="grip" size={20} />
              </button>
              <button type="button" className={styles.sectionMain} onClick={() => actions.select(id)} aria-current={selected === id ? "true" : undefined}>
                <span className={styles.sectionThumb}>{SECTION_THUMBS[block.type] ?? null}</span>
                <span className={styles.sectionText}>
                  <span className={styles.sectionName}>{label}</span>
                  {block.hidden ? <span className={styles.badge}>{b.hiddenBadge}</span> : resting?.has(id) ? <span className={styles.badge}>{b.notDrawnBadge}</span> : null}
                </span>
              </button>
              <span className={styles.stepButtons}>
                <button type="button" className="quiet" onClick={() => actions.move(moved(order, index, -1), id)} disabled={index === 0} aria-label={`${b.moveUp}: ${label}`}>
                  <Icon name="up" size={18} />
                </button>
                <button type="button" className="quiet" onClick={() => actions.move(moved(order, index, 1), id)} disabled={index === order.length - 1} aria-label={`${b.moveDown}: ${label}`}>
                  <Icon name="down" size={18} />
                </button>
              </span>
              <SectionMenu label={label} hidden={Boolean(block.hidden)} onCopy={() => actions.copy(id)} onToggle={() => actions.toggleHidden(id)} onRemove={() => actions.remove(id)} />
            </li>
          );
        })}
      </ol>
      <p className="visually-hidden" role="status" aria-live="assertive">
        {sortable.announcement}
      </p>
    </>
  );
}

const moved = (order: string[], index: number, by: number) => {
  const next = [...order];
  const [id] = next.splice(index, 1);
  next.splice(index + by, 0, id!);
  return next;
};

/** Copy, hide and remove, behind one button. */
export function SectionMenu({ label, hidden, onCopy, onToggle, onRemove }: { label: string; hidden: boolean; onCopy: () => void; onToggle: () => void; onRemove: () => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = (then: () => void) => () => {
    if (menu.current) menu.current.open = false;
    then();
  };
  return (
    <details ref={menu} className={styles.menu}>
      <summary className="button quiet" aria-label={b.more(label)}>
        <Icon name="more" size={20} />
      </summary>
      <div className={styles.menuList}>
        <button type="button" className="quiet" onClick={close(onCopy)}>
          <Icon name="copy" size={18} />
          {b.copy}
        </button>
        <button type="button" className="quiet" onClick={close(onToggle)}>
          <Icon name={hidden ? "eye" : "eyeOff"} size={18} />
          {hidden ? b.show : b.hide}
        </button>
        <button type="button" className="quiet danger" onClick={close(onRemove)}>
          <Icon name="bin" size={18} />
          {b.remove}
        </button>
      </div>
    </details>
  );
}

/** What can be added, each with a little picture of what it looks like. */
export function SectionPicker({ open, onPick, onClose }: { open: boolean; onPick: (type: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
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
        <h2 id={titleId}>{b.addTitle}</h2>
        <button type="button" className="quiet" onClick={onClose} aria-label={b.cancel}>
          <Icon name="close" />
        </button>
      </header>
      <p className="hint">{b.addHint}</p>
      <ul className={styles.typeList}>
        {blockDefinitions.map((definition) => {
          const type = typeName(definition.type);
          return (
            <li key={definition.type}>
              <button type="button" className={styles.typeOption} onClick={() => onPick(definition.type)}>
                <span className={styles.typeThumb}>{SECTION_THUMBS[definition.type]}</span>
                <span>
                  <strong>{type?.name ?? definition.label}</strong>
                  <span className="hint">{type?.about}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}
