"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { reorderArtworksAction, setStatusFromListAction } from "@/app/hallinta/_actions/artworks";
import type { CmsArtworkCard } from "@/lib/artworks/cms-view";
import { formatSize } from "@/lib/format";
import { t } from "@/lib/labels";
import { ArtworkPicture, fitPlain } from "../artwork-picture";
import { Icon } from "../icons";
import { StatusBadge } from "../status-badge";
import { uploadText, useUploads } from "../upload/upload-queue";
import styles from "./artwork-list.module.css";

const s = t.studio.list;
type Filter = "all" | "draft" | "published" | "hidden";

interface Drag {
  id: string;
  before: string[];
  pointerId: number;
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A card's place in the grid, whatever it is gliding through on its way there. */
const placeOf = (element: HTMLElement) => ({ left: element.offsetLeft, top: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight });

const media = (card: CmsArtworkCard) => card.media.map((m) => (t.artwork.knownMedia as Record<string, string>)[m] ?? m);

function matches(card: CmsArtworkCard, query: string) {
  if (!query) return true;
  const haystack = [card.title, card.year ? String(card.year) : "", ...media(card)].join(" ").toLocaleLowerCase("fi");
  return query
    .toLocaleLowerCase("fi")
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item!);
  return next;
}

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** All her works, pictures first: search, a state filter, and her order by dragging, by keyboard or by buttons. */
export function ArtworkList({ cards }: { cards: CmsArtworkCard[] }) {
  const router = useRouter();
  const { uploads, retry } = useUploads();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState(() => cards.map((c) => c.id));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [lifted, setLifted] = useState<{ id: string; before: string[] } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [cardProblems, setCardProblems] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const elements = useRef(new Map<string, HTMLLIElement>());
  const lastPlaces = useRef(new Map<string, { left: number; top: number }>());
  const grid = useRef<HTMLUListElement>(null);

  // A fresh list from the server (after saving, or from another window) replaces ours unless she is mid-move.
  const [shownCards, setShownCards] = useState(cards);
  if (shownCards !== cards && !drag && !lifted) {
    setShownCards(cards);
    setOrder(cards.map((c) => c.id));
  }

  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const ordered = order.map((id) => byId.get(id)).filter((c): c is CmsArtworkCard => Boolean(c));
  const counts = {
    all: cards.length,
    draft: cards.filter((c) => c.status === "draft").length,
    published: cards.filter((c) => c.status === "published").length,
    hidden: cards.filter((c) => c.status === "hidden").length
  };
  const visible = ordered.filter((c) => (filter === "all" || c.status === filter) && matches(c, query.trim()));
  const canOrder = filter === "all" && !query.trim();

  // Cards glide to their new places (unless she has asked for less motion), each from where it is seen right now: a
  // card may be sent on again before it has arrived.
  useLayoutEffect(() => {
    const animate = !reduceMotion();
    for (const [id, element] of elements.current) {
      const now = placeOf(element);
      const last = lastPlaces.current.get(id);
      lastPlaces.current.set(id, now);
      if (!animate || !last || id === drag?.id || (last.left === now.left && last.top === now.top)) continue;
      const underway = new DOMMatrixReadOnly(getComputedStyle(element).transform);
      for (const glide of element.getAnimations()) if (glide.id === "glide") glide.cancel();
      element.animate(
        [{ transform: `translate(${last.left + underway.e - now.left}px, ${last.top + underway.f - now.top}px)` }, { transform: "none" }],
        { id: "glide", duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }
      );
    }
  }, [order, drag?.id]);

  function commit(next: string[], id: string) {
    const card = byId.get(id);
    setOrder(next);
    void reorderArtworksAction(next).then((result) => {
      if (result.ok) setAnnouncement(s.dropped(card?.title ?? "", next.indexOf(id) + 1));
      else {
        setAnnouncement(s.orderConflict);
        router.refresh();
      }
    });
  }
  function step(id: string, by: -1 | 1) {
    const from = order.indexOf(id);
    const to = from + by;
    if (to < 0 || to >= order.length) return order;
    return move(order, from, to);
  }

  // --- Dragging by pointer (mouse, finger or pen), from the handle. The window follows the pointer: moving the
  // card in the list moves its element too, and an element that moves loses its pointer capture.
  const orderRef = useRef(order);
  const dragRef = useRef(drag);
  const commitRef = useRef(commit);
  useEffect(() => {
    orderRef.current = order;
    dragRef.current = drag;
    commitRef.current = commit;
  });

  function startDrag(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (!canOrder || event.button !== 0) return;
    event.preventDefault();
    const rect = elements.current.get(id)!.getBoundingClientRect();
    const next = { id, before: order, pointerId: event.pointerId, grabX: event.clientX - rect.left, grabY: event.clientY - rect.top, x: event.clientX, y: event.clientY, width: rect.width, height: rect.width * 0.75 };
    dragRef.current = next;
    setDrag(next);
  }

  const dragKey = drag ? `${drag.id}:${drag.pointerId}` : null;
  useEffect(() => {
    if (!dragKey) return;
    // The place under the middle of the lifted card is its new place. Places are the grid's own, not where the cards
    // are drawn: one gliding past would otherwise be taken for the place, and send the lifted card back again.
    const place = () => {
      const current = dragRef.current;
      const box = grid.current?.getBoundingClientRect();
      if (!current || !box) return;
      const x = current.x - current.grabX + current.width / 2 - box.left;
      const y = current.y - current.grabY + current.height / 2 - box.top;
      const list = orderRef.current;
      for (const [id, element] of elements.current) {
        const q = placeOf(element);
        if (x < q.left || x > q.left + q.width || y < q.top || y > q.top + q.height) continue;
        const from = list.indexOf(current.id), to = list.indexOf(id);
        if (to === from) return;
        const next = move(list, from, to);
        orderRef.current = next;
        setOrder(next);
        setAnnouncement(s.moved(byId.get(current.id)?.title ?? "", to + 1, list.length));
        return;
      }
    };
    const onMove = (event: globalThis.PointerEvent) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      event.preventDefault();
      const next = { ...current, x: event.clientX, y: event.clientY };
      dragRef.current = next;
      setDrag(next);
      place();
    };
    const finish = (event: globalThis.PointerEvent, cancelled: boolean) => {
      const current = dragRef.current;
      if (!current || event.pointerId !== current.pointerId) return;
      dragRef.current = null;
      setDrag(null);
      if (cancelled) {
        setOrder(current.before);
        return;
      }
      const list = orderRef.current;
      if (current.before.join() !== list.join()) commitRef.current(list, current.id);
    };
    const onUp = (event: globalThis.PointerEvent) => finish(event, false);
    const onCancel = (event: globalThis.PointerEvent) => finish(event, true);
    // Escape puts the card back.
    const onKey = (event: globalThis.KeyboardEvent) => {
      const current = dragRef.current;
      if (event.key !== "Escape" || !current) return;
      dragRef.current = null;
      setOrder(current.before);
      setDrag(null);
      setAnnouncement(s.cancelled(byId.get(current.id)?.title ?? ""));
    };
    // Near the top or bottom of the window the page scrolls along, and the place follows what passes under.
    let frame = 0;
    const tick = () => {
      const current = dragRef.current;
      if (current) {
        const edge = 90;
        const by = current.y < edge ? -Math.ceil((edge - current.y) / 6) : current.y > window.innerHeight - edge ? Math.ceil((current.y - (window.innerHeight - edge)) / 6) : 0;
        if (by) {
          window.scrollBy(0, by);
          place();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // The browser would otherwise keep a card in view by scrolling as the cards change places under the pointer.
    const root = document.documentElement;
    const anchor = root.style.overflowAnchor;
    root.style.overflowAnchor = "none";
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      root.style.overflowAnchor = anchor;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
    };
  }, [dragKey, byId]);

  // --- Moving by keyboard: Space lifts, arrows move, Space or Enter drops, Escape cancels.
  function handleKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (!canOrder) return;
    const title = byId.get(id)?.title ?? "";
    const key = event.key;
    if (!lifted) {
      if (key === " " || key === "Enter") {
        event.preventDefault();
        setLifted({ id, before: order });
        setAnnouncement(s.lifted(title, order.indexOf(id) + 1, order.length));
      }
      return;
    }
    if (key === "ArrowUp" || key === "ArrowLeft" || key === "ArrowDown" || key === "ArrowRight") {
      event.preventDefault();
      const next = step(id, key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1);
      setOrder(next);
      setAnnouncement(s.moved(title, next.indexOf(id) + 1, next.length));
    } else if (key === " " || key === "Enter") {
      event.preventDefault();
      const before = lifted.before;
      setLifted(null);
      if (before.join() !== order.join()) commit(order, id);
      else setAnnouncement(s.cancelled(title));
    } else if (key === "Escape") {
      event.preventDefault();
      setOrder(lifted.before);
      setLifted(null);
      setAnnouncement(s.cancelled(title));
    }
  }

  async function quickStatus(card: CmsArtworkCard) {
    setBusy(card.id);
    const result = await setStatusFromListAction(card.id, card.status === "published" ? "hidden" : "published");
    setBusy(null);
    setCardProblems((all) => ({ ...all, [card.id]: result.ok ? "" : result.problem === "needsSize" ? t.studio.publish.needsSize : t.photo.errors.tuntematon }));
    if (result.ok) router.refresh();
  }

  const dragged = drag ? byId.get(drag.id) : undefined;

  return (
    <div>
      <div className={styles.tools}>
        <label className={styles.search}>
          <span className="visually-hidden">{s.search}</span>
          <Icon name="search" className={styles.searchIcon} />
          <input type="search" value={query} placeholder={s.searchPlaceholder} onChange={(e) => setQuery(e.target.value)} aria-label={s.search} />
        </label>
        <div className={styles.filters} role="radiogroup" aria-label={s.filter}>
          {(["all", "draft", "published", "hidden"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={filter === value}
              className={styles.filter}
              onClick={() => setFilter(value)}
            >
              {filter === value ? <Icon name="check" size={18} /> : null}
              {s[value === "all" ? "all" : value === "draft" ? "drafts" : value]} <span className={styles.count}>{counts[value]}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="hint">{cards.length === 0 ? null : canOrder ? s.orderHint : s.orderNeedsAll}</p>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      {cards.length === 0 ? <p className={styles.empty}>{s.empty}</p> : null}
      {cards.length > 0 && visible.length === 0 ? <p className={styles.empty}>{s.noMatches}</p> : null}

      <ul ref={grid} className={styles.grid}>
        {visible.map((card) => {
          const upload = uploads.find((u) => u.artworkId === card.id);
          const index = order.indexOf(card.id);
          const isMoving = drag?.id === card.id || lifted?.id === card.id;
          return (
            <li
              key={card.id}
              ref={(element) => {
                if (element) elements.current.set(card.id, element);
                else elements.current.delete(card.id);
              }}
              className={`${styles.card} ${isMoving ? styles.moving : ""}`}
            >
              <Link href={`/hallinta/teokset/${card.id}`} className={styles.pictureLink} draggable={false}>
                <span className={styles.mat}>
                  {card.picture ? (
                    <ArtworkPicture picture={card.picture} sizes="(min-width: 900px) 22vw, 46vw" className={styles.picture} fit />
                  ) : upload ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={upload.previewUrl} alt="" className={fitPlain} onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                  ) : (
                    <span className={styles.noPicture}>
                      <Icon name="image" size={30} />
                      {s.noPicture}
                    </span>
                  )}
                </span>
                <span className={styles.title}>{card.title}</span>
              </Link>
              <p className={styles.meta}>
                {[card.year, card.widthCm && card.heightCm ? formatSize(card.widthCm, card.heightCm) : null].filter(Boolean).join(" · ")}
              </p>
              <StatusBadge status={card.status} pending={card.hasPending} given={card.given} />
              {upload ? (
                <div className={styles.upload} role={upload.state === "failed" ? "alert" : undefined}>
                  <span>{uploadText(upload)}</span>
                  {upload.state === "sending" ? <progress max={1} value={upload.progress} /> : null}
                  {upload.state === "failed" && upload.problem !== "refused" ? (
                    <button type="button" onClick={() => retry(upload.key)}>
                      {t.studio.upload.retry}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {cardProblems[card.id] ? (
                <p role="alert" className={`alert ${styles.problem}`}>
                  {cardProblems[card.id]}
                </p>
              ) : null}
              <div className={styles.actions}>
                <button type="button" className={styles.statusButton} onClick={() => quickStatus(card)} disabled={busy === card.id}>
                  <Icon name={card.status === "published" ? "eyeOff" : "eye"} size={18} />
                  {card.status === "published" ? s.hide : s.publish}
                </button>
                {canOrder ? (
                  <span className={styles.order}>
                    <button
                      type="button"
                      className={`quiet ${styles.stepButton}`}
                      aria-label={s.earlier(card.title)}
                      disabled={index === 0}
                      onClick={() => commit(step(card.id, -1), card.id)}
                    >
                      <Icon name="up" />
                    </button>
                    <button
                      type="button"
                      className={`quiet ${styles.stepButton}`}
                      aria-label={s.later(card.title)}
                      disabled={index === order.length - 1}
                      onClick={() => commit(step(card.id, 1), card.id)}
                    >
                      <Icon name="down" />
                    </button>
                    <button
                      type="button"
                      className={`quiet ${styles.handle}`}
                      aria-label={s.handle(card.title)}
                      aria-pressed={lifted?.id === card.id}
                      onPointerDown={(e) => startDrag(e, card.id)}
                      onKeyDown={(e) => handleKey(e, card.id)}
                      onBlur={() => {
                        if (lifted?.id === card.id) {
                          if (lifted.before.join() !== order.join()) commit(order, card.id);
                          setLifted(null);
                        }
                      }}
                    >
                      <Icon name="grip" />
                    </button>
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {drag && dragged ? (
        <div className={styles.ghost} style={{ left: drag.x - drag.grabX, top: drag.y - drag.grabY, width: drag.width }} aria-hidden="true">
          <span className={styles.mat}>
            {dragged.picture ? <ArtworkPicture picture={dragged.picture} sizes="300px" className={styles.picture} fit /> : null}
          </span>
          <span className={styles.title}>{dragged.title}</span>
        </div>
      ) : null}
    </div>
  );
}
