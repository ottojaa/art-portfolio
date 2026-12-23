"use client";

// The pages: the home page first, then her other pages in the menu's order. Dragging one (or the arrows) changes the
// menu at once, like the order of works; each row says whether the page is in the menu and whether it has changes
// that are not public yet. Binning is undone from the bin.
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { reorderPagesAction, binPageAction } from "@/app/hallinta/_actions/documents";
import { te } from "@/lib/labels";
import { Icon } from "../icons";
import { useSortable } from "./use-sortable";
import styles from "./builder.module.css";

const b = te.builder;
const l = b.list;

export interface ListedPage {
  id: string;
  slug: string;
  title: string;
  inMenu: boolean;
  isPublic: boolean;
  changed: boolean;
}

function State({ page, isHome }: { page: Pick<ListedPage, "isPublic" | "changed">; isHome?: boolean }) {
  if (!page.isPublic) return <span className={styles.badge}>{isHome ? l.homeStarter : l.notPublic}</span>;
  if (page.changed) return <span className={styles.badge} data-tone="warn">{l.changed}</span>;
  return <span className="hint">{l.upToDate}</span>;
}

export function PageList({ home, pages: initial }: { home: { id: string; isPublic: boolean; changed: boolean }; pages: ListedPage[] }) {
  const [pages, setPages] = useState(initial);
  const [said, setSaid] = useState("");
  const byId = new Map(pages.map((p) => [p.id, p]));
  const move = (order: string[]) => {
    const before = pages;
    setPages(order.map((id) => byId.get(id)!));
    reorderPagesAction(order).then(
      () => setSaid(l.saved),
      () => {
        setPages(before);
        setSaid(l.failed);
      }
    );
  };
  const sortable = useSortable({
    ids: pages.map((p) => p.id),
    name: (id) => byId.get(id)?.title ?? "",
    onDrop: move,
    texts: { lifted: b.lifted, moved: b.movedTo, dropped: b.dropped, cancelled: b.moveCancelled }
  });
  const hintId = useId();
  const order = sortable.order;
  const [pending, startTransition] = useTransition();
  const toBin = (id: string) => {
    const form = new FormData();
    form.set("id", id);
    form.set("inBin", "1");
    startTransition(() => binPageAction(form));
  };

  return (
    <>
      <ul className={styles.pages}>
        <li className={styles.pageRow}>
          <span className={styles.gripSpace} aria-hidden="true">
            <Icon name="home" size={20} />
          </span>
          <Link href={`/hallinta/sivut/${home.id}`} className={styles.pageMain}>
            <span className={styles.pageName}>{l.home}</span>
            <span className={styles.pageMeta}>
              <span className="hint">{l.homeHint}</span>
              <State page={home} isHome />
            </span>
          </Link>
        </li>
      </ul>

      <h2 className={styles.listTitle}>{l.pagesTitle}</h2>
      {pages.length === 0 ? <p className="hint">{l.none}</p> : null}
      <p id={hintId} className="visually-hidden">
        {b.handleHint}
      </p>
      <ol className={styles.pages}>
        {order.map((id, index) => {
          const page = byId.get(id);
          if (!page) return null;
          return (
            <li key={id} ref={sortable.item(id)} className={styles.pageRow} data-moving={sortable.movingId === id || undefined}>
              <button type="button" className={styles.grip} aria-label={l.handle(page.title)} aria-describedby={hintId} {...sortable.handle(id)}>
                <Icon name="grip" size={20} />
              </button>
              <Link href={`/hallinta/sivut/${page.id}`} className={styles.pageMain}>
                <span className={styles.pageName}>{page.title}</span>
                <span className={styles.pageMeta}>
                  <span className="hint">/{page.slug}</span>
                  {page.inMenu ? null : <span className={styles.badge}>{l.notInMenu}</span>}
                  <State page={page} />
                </span>
              </Link>
              <span className={styles.pageSteps}>
                <button type="button" className="quiet" onClick={() => move(stepped(order, index, -1))} disabled={index === 0} aria-label={`${b.moveUp}: ${page.title}`}>
                  <Icon name="up" size={18} />
                </button>
                <button type="button" className="quiet" onClick={() => move(stepped(order, index, 1))} disabled={index === order.length - 1} aria-label={`${b.moveDown}: ${page.title}`}>
                  <Icon name="down" size={18} />
                </button>
              </span>
              <button type="button" className="quiet" onClick={() => toBin(page.id)} disabled={pending} aria-label={l.toBinLabel(page.title)} title={l.toBin}>
                <Icon name="bin" size={18} />
              </button>
            </li>
          );
        })}
      </ol>
      {pages.length ? <p className="hint">{l.binHint}</p> : null}
      <p className="visually-hidden" role="status" aria-live="assertive">
        {sortable.announcement}
      </p>
      <p className={styles.listSaid} role="status" aria-live="polite">
        {said}
      </p>
    </>
  );
}

const stepped = (order: string[], index: number, by: number) => {
  const next = [...order];
  const [id] = next.splice(index, 1);
  next.splice(index + by, 0, id!);
  return next;
};
