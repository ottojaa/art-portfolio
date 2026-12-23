"use client";

// The all-works page's controls: true or even sizes, and the colour filter. The paintings themselves come from the
// server; this hides and shows them in place, so the wall rearranges (with a view transition, the paintings on
// screen gliding to their new places) and the address follows, replaced rather than added to history.
import { usePathname, useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { t } from "@/lib/labels";
import type { ColourFamily } from "@/lib/photos/families";
import { FAMILY_SWATCHES } from "@/lib/site/colour";
import { parseWorksView, showsWork, worksViewQuery, type WorksView } from "@/lib/public/works-query";
import { prefersReducedMotion } from "./use-reduced-motion";

interface Props {
  attrs: Record<string, unknown> & { style?: CSSProperties };
  title: string;
  total: number;
  /** Each work's colours, in the wall's order, for the count. */
  colours: string[][];
  /** The colour families any work has, in the filter's order; null when the filter is off. */
  families: ColourFamily[] | null;
  children: ReactNode;
}

const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.bottom > -100 && r.top < innerHeight + 100 && r.width > 0;
};

export function WorksWall({ attrs, title, total, colours, families, children }: Props) {
  const params = useSearchParams();
  const path = usePathname();
  const section = useRef<HTMLElement>(null);
  const read = (): WorksView => {
    const v = parseWorksView(params);
    return families ? { ...v, colours: v.colours.filter((c) => families.includes(c)) } : { ...v, colours: [] };
  };
  const query = params.toString();
  // The view is the address's, except just after a change, before the router has caught up with the new address.
  const [local, setLocal] = useState<{ at: string; view: WorksView } | null>(null);
  const view = local && local.at === query ? local.view : read();
  const setView = (next: WorksView) => setLocal({ at: query, view: next });

  const pickedKey = view.colours.join(",");
  useLayoutEffect(() => {
    const picked = pickedKey ? pickedKey.split(",") : [];
    section.current?.querySelectorAll<HTMLElement>(".wall-grid .hang").forEach((hang) => {
      const show = showsWork((hang.dataset.colours ?? "").split(" "), picked);
      hang.hidden = !show;
      if (show) hang.classList.add("in");
    });
  }, [pickedKey]);

  const change = (next: WorksView) => {
    const q = worksViewQuery(next);
    history.replaceState(null, "", `${path}${q}`);
    const grid = section.current?.querySelectorAll<HTMLElement>(".wall-grid .hang") ?? [];
    if (prefersReducedMotion() || !document.startViewTransition) return setView(next);
    const named = [...grid].filter((h) => !h.hidden && onScreen(h));
    named.forEach((h, i) => (h.style.viewTransitionName = `h${i}`));
    document.documentElement.setAttribute("data-vt-filter", "");
    document
      .startViewTransition(() => {
        flushSync(() => setView(next));
        // The paintings that come into view get names too, so they arrive from where they were.
        let i = named.length;
        grid.forEach((h) => {
          if (!h.hidden && !h.style.viewTransitionName && onScreen(h)) h.style.viewTransitionName = `h${i++}`;
        });
      })
      .finished.finally(() => {
        grid.forEach((h) => (h.style.viewTransitionName = ""));
        document.documentElement.removeAttribute("data-vt-filter");
      });
  };

  const toggle = (c: ColourFamily) =>
    change({ ...view, colours: view.colours.includes(c) ? view.colours.filter((x) => x !== c) : (families ?? []).filter((f) => f === c || view.colours.includes(f)) });
  const shown = colours.filter((cs) => showsWork(cs, view.colours)).length;
  const count = view.colours.length
    ? shown
      ? t.works.filtered(
          t.site.worksCount(shown),
          view.colours.map((c) => t.colours[c].toLowerCase())
        )
      : t.works.noneMatch
    : "";

  return (
    <section ref={section} className={`p-works mode-${view.even ? "even" : "scale"}`} {...attrs}>
      <div className="works-head" data-reveal="" suppressHydrationWarning>
        <h1>{title}</h1>
        <p>{t.site.worksCount(total)}.</p>
        {total > 1 ? (
          <div className="seg" role="group" aria-label={t.works.view}>
            <button type="button" aria-pressed={!view.even} onClick={() => view.even && change({ ...view, even: false })}>
              {t.works.trueSize}
            </button>
            <button type="button" aria-pressed={view.even} onClick={() => !view.even && change({ ...view, even: true })}>
              {t.works.evenSize}
            </button>
          </div>
        ) : null}
        {families && families.length > 1 ? (
          <div className="col-filter" role="group" aria-label={t.works.filterGroup}>
            <span className="cf-k">{t.works.filter}</span>
            {families.map((c) => (
              <button
                key={c}
                type="button"
                className="cf-sw"
                data-c={c}
                style={{ "--c": FAMILY_SWATCHES[c] } as CSSProperties}
                aria-pressed={view.colours.includes(c)}
                aria-label={t.colours[c]}
                title={t.colours[c]}
                onClick={() => toggle(c)}
              />
            ))}
            <button type="button" className="linkish cf-clear" hidden={!view.colours.length} onClick={() => change({ ...view, colours: [] })}>
              {t.works.showAll}
            </button>
            <p className="cf-count" aria-live="polite">
              {count}
            </p>
          </div>
        ) : null}
      </div>
      {children}
    </section>
  );
}
