"use client";

// Reordering a short vertical list by dragging a handle (mouse, finger or pen), or from the keyboard: Space lifts,
// arrows move, Space or Enter drops, Escape puts it back. The list shows the new order while she moves; `onDrop`
// gets it once, when she lets go, so a move is one step.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item!);
  return next;
}

interface Options {
  ids: string[];
  name: (id: string) => string;
  onDrop: (order: string[], id: string) => void;
  texts: {
    lifted: (name: string, place: number, of: number) => string;
    moved: (name: string, place: number, of: number) => string;
    dropped: (name: string, place: number) => string;
    cancelled: (name: string) => string;
  };
}

export function useSortable({ ids, name, onDrop, texts }: Options) {
  const [moving, setMoving] = useState<{ id: string; before: string[]; order: string[]; pointer: number | null } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const elements = useRef(new Map<string, HTMLElement>());
  const state = useRef(moving);
  const drop = useRef(onDrop);
  useEffect(() => {
    state.current = moving;
    drop.current = onDrop;
  });

  const order = moving ? moving.order : ids;

  const finish = (cancelled: boolean) => {
    const current = state.current;
    if (!current) return;
    state.current = null;
    setMoving(null);
    if (cancelled || current.before.join() === current.order.join()) {
      setAnnouncement(texts.cancelled(name(current.id)));
      return;
    }
    setAnnouncement(texts.dropped(name(current.id), current.order.indexOf(current.id) + 1));
    drop.current(current.order, current.id);
  };

  const pointerId = moving?.pointer ?? null;
  useEffect(() => {
    if (pointerId === null) return;
    const scroller = (el: HTMLElement | undefined) => {
      for (let p = el?.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowY;
        if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
      }
      return null;
    };
    let y = 0;
    let frame = 0;
    const place = () => {
      const current = state.current;
      if (!current) return;
      for (const [id, el] of elements.current) {
        if (id === current.id) continue;
        const r = el.getBoundingClientRect();
        if (y >= r.top && y <= r.bottom) {
          const from = current.order.indexOf(current.id);
          const to = current.order.indexOf(id);
          // Past the row's middle, so that a short row swapped with a tall one doesn't swap straight back.
          const past = to > from ? y > (r.top + r.bottom) / 2 : y < (r.top + r.bottom) / 2;
          if (from !== to && past) {
            const next = { ...current, order: moveItem(current.order, from, to) };
            state.current = next;
            setMoving(next);
            setAnnouncement(texts.moved(name(current.id), to + 1, next.order.length));
          }
          return;
        }
      }
    };
    const onMove = (event: globalThis.PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      event.preventDefault();
      y = event.clientY;
      place();
    };
    const onUp = (event: globalThis.PointerEvent) => event.pointerId === pointerId && finish(false);
    const onCancel = (event: globalThis.PointerEvent) => event.pointerId === pointerId && finish(true);
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && finish(true);
    // Near the edge of the scrolling panel it scrolls along.
    const tick = () => {
      const current = state.current;
      const box = scroller(current ? elements.current.get(current.id) : undefined);
      if (box && y) {
        const r = box.getBoundingClientRect();
        const by = y < r.top + 48 ? -8 : y > r.bottom - 48 ? 8 : 0;
        if (by) {
          box.scrollBy(0, by);
          place();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey);
    };
    // finish and texts are stable enough: they read the latest state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointerId]);

  const handle = (id: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const next = { id, before: ids, order: ids, pointer: event.pointerId };
      state.current = next;
      setMoving(next);
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const key = event.key;
      const current = state.current;
      if (!current || current.pointer !== null) {
        if (key === " " || key === "Enter") {
          event.preventDefault();
          const next = { id, before: ids, order: ids, pointer: null };
          state.current = next;
          setMoving(next);
          setAnnouncement(texts.lifted(name(id), ids.indexOf(id) + 1, ids.length));
        }
        return;
      }
      if (key === "ArrowUp" || key === "ArrowDown") {
        event.preventDefault();
        const from = current.order.indexOf(id);
        const to = from + (key === "ArrowUp" ? -1 : 1);
        if (to < 0 || to >= current.order.length) return;
        const next = { ...current, order: moveItem(current.order, from, to) };
        state.current = next;
        setMoving(next);
        setAnnouncement(texts.moved(name(id), to + 1, next.order.length));
        // The handle moves with its row; keep it focused.
        requestAnimationFrame(() => elements.current.get(id)?.querySelector<HTMLElement>("[data-handle]")?.focus());
      } else if (key === " " || key === "Enter") {
        event.preventDefault();
        finish(false);
      } else if (key === "Escape" || key === "Tab") {
        if (key === "Escape") event.preventDefault();
        finish(true);
      }
    },
    "data-handle": "",
    "aria-pressed": moving?.id === id && moving.pointer === null ? true : undefined
  });

  return {
    order,
    movingId: moving?.id ?? null,
    announcement,
    handle,
    item: (id: string) => (el: HTMLElement | null) => {
      if (el) elements.current.set(id, el);
      else elements.current.delete(id);
    }
  };
}
