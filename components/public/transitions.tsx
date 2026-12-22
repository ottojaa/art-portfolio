"use client";

// Page transitions, as the design round made them. When one painting is on both pages it moves from one place to the
// other and the rest of the page cross-fades; anything else only fades. A painting counts as being on both pages only
// if, on the page it starts from, it shows the whole painting at rest: not a banner background or a detail
// ([data-nomorph]), not a hidden slide, not in the middle of its own movement, at least half on screen and not cut
// off by a scrolling row. Anything else would stretch, zoom or draw outside its box during the change.
//
// React starts the browser's view transition itself when the new page commits, for links and for Back and Forward
// alike (with React 19.3 and Next 16.5: Next's guide says Back doesn't animate, but on this build it does, and the
// frame-by-frame checks rely on it). So on a slow connection the old page stays live until the new one is there (a
// thin line shows it is coming). The names are set by hand: on the old page just before React takes its picture
// (getSnapshotBeforeUpdate), on the new page inside the update (componentDidUpdate). Scroll positions are kept here,
// per address, so Back returns to where the visitor was.
import { usePathname } from "next/navigation";
import { Component, useEffect, useState, ViewTransition } from "react";
import { prefersReducedMotion } from "./use-reduced-motion";

interface Route {
  path: string;
  work: string | null;
}
const parse = (path: string): Route => {
  const m = path.match(/^\/teokset\/([^/?#]+)/);
  return { path, work: m ? decodeURIComponent(m[1]!) : null };
};

const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document) => [...root.querySelectorAll<T>(selector)];
const main = () => document.querySelector<HTMLElement>(".site-main") ?? document.body;

/** Changing size or place right now (a fade does not count). */
function geometric(animation: Animation) {
  if (animation instanceof CSSTransition) return /transform|scale|translate|width|height|inset|top|left/.test(animation.transitionProperty);
  try {
    return (animation.effect as KeyframeEffect).getKeyframes().some((k) => "transform" in k || "scale" in k || "translate" in k);
  } catch {
    return true;
  }
}
const moving = (el: Element | null) => !!el && el.getAnimations().some((a) => a.playState === "running" && geometric(a));
/** What moves between the pages: a framed work moves with its frame, mat and glass; otherwise the picture itself. */
const shared = (img: Element) => (img.closest(".fr") as HTMLElement | null) ?? (img as HTMLElement);

function clipped(el: Element, r: DOMRect) {
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflow === "visible" && cs.clipPath === "none") continue;
    const q = a.getBoundingClientRect();
    if (r.left < q.left - 2 || r.top < q.top - 2 || r.right > q.right + 2 || r.bottom > q.bottom + 2) return true;
  }
  return false;
}

export function shareable(el: Element | null): el is HTMLElement {
  if (!el || el.closest('[data-nomorph], [aria-hidden="true"]') || moving(el) || moving(el.closest("a"))) return false;
  const box = shared(el);
  if (box !== el && moving(box)) return false;
  const r = box.getBoundingClientRect();
  if (!r.width || !r.height) return false;
  const seen =
    Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
  return seen >= 0.5 * r.width * r.height && !clipped(box, r);
}

const findWork = (slug: string) => $$<HTMLImageElement>("img.art[data-slug]", main()).find((img) => img.dataset.slug === slug && shareable(img)) ?? null;

function name(el: HTMLElement | null, value: string) {
  if (el) el.style.viewTransitionName = value;
}
function clearNames() {
  for (const el of $$('[style*="view-transition-name"]')) el.style.viewTransitionName = "";
  document.documentElement.removeAttribute("data-vt-solo");
}

/** Scroll positions per address, so Back returns to where the visitor was. */
const scrolls = new Map<string, number>();
const here = () => location.pathname;

/** What the next commit is: a link followed (with the picture that was clicked), or a step through history. */
let pending: { kind: "push"; origin: HTMLImageElement | null; from: string } | { kind: "pop"; from: string; named: boolean; morphed: boolean } | null = null;
/** Ends the browser's update of a Back or Forward this started, once React has the new page in. */
let popCommitted: (() => void) | null = null;
let redispatching = false;
let firstPage = true;

/** Names the old page's painting: the one that will move into, or out of, an artwork page. */
function nameOldPage(from: Route, to: Route, origin: HTMLImageElement | null) {
  clearNames();
  let morphIn = false;
  if (to.work) {
    const source = origin && origin.dataset.slug === to.work && shareable(origin) ? origin : findWork(to.work);
    if (source) {
      name(shared(source), "morph");
      morphIn = true;
    }
  }
  if (from.work && !to.work) {
    const big = document.querySelector<HTMLElement>("[data-morph]");
    if (big) name(shared(big), "morph");
  }
  return morphIn;
}

/** Names the new page's painting, once the new page is in and scrolled where it belongs. */
function nameNewPage(from: Route, to: Route, morphIn: boolean) {
  if (to.work) {
    const big = document.querySelector<HTMLElement>("[data-morph]");
    if (big && (morphIn || from.work)) name(shared(big), "morph");
  } else if (from.work) {
    // The thumbnail of the work we came from, if it is on screen: the big painting shrinks into it. Otherwise the big
    // one fades out with the page instead of hanging over the new one.
    const thumb = findWork(from.work);
    if (thumb) name(shared(thumb), "morph");
    else document.documentElement.setAttribute("data-vt-solo", "");
  }
}

function afterTransition() {
  // React keeps the transition it started here; without one, names are cleared once any transition is surely over.
  const transition = (document as Document & { __reactViewTransition?: { finished: Promise<void> } | null }).__reactViewTransition;
  if (transition) transition.finished.finally(clearNames);
  else setTimeout(clearNames, 1200);
}

/** Runs in the commit of every page change: before React's picture of the old page, and after the new one is in. */
class Commit extends Component<{ path: string; onDone: (path: string) => void }> {
  getSnapshotBeforeUpdate(previous: { path: string }) {
    if (previous.path === this.props.path) return null;
    const p = pending;
    // Back and Forward: the scroll position was noted, and the old page named, before the browser took its picture.
    if (p?.kind === "pop") return { morphIn: p.morphed, pop: true };
    scrolls.set(previous.path, scrollY);
    const morphIn = nameOldPage(parse(previous.path), parse(this.props.path), p?.kind === "push" ? p.origin : null);
    return { morphIn, pop: false };
  }

  componentDidUpdate(previous: { path: string }, _state: unknown, snapshot: { morphIn: boolean; pop: boolean } | null) {
    if (!snapshot) return;
    const from = parse(previous.path), to = parse(this.props.path);
    window.scrollTo({ top: snapshot.pop ? (scrolls.get(this.props.path) ?? 0) : 0, behavior: "instant" });
    nameNewPage(from, to, snapshot.morphIn);
    // After the first page, heroes arrive at rest: their opening motion would fight the page change.
    if (!firstPage) document.documentElement.setAttribute("data-arrived", "");
    main().focus({ preventScroll: true });
    pending = null;
    this.props.onDone(this.props.path);
    if (snapshot.pop && popCommitted) popCommitted();
    else afterTransition();
  }

  render() {
    return null;
  }
}

export function TransitionDirector() {
  const path = usePathname();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    history.scrollRestoration = "manual";
    firstPage = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastY = scrollY;
    const onScroll = () => (lastY = scrollY);

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const a = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
      if (a.pathname === location.pathname) return;
      pending = { kind: "push", origin: a.querySelector<HTMLImageElement>("img.art"), from: here() };
      clearTimeout(timer);
      timer = setTimeout(() => setLoading(true), 300);
    };

    // Back and Forward. React renders these at once, without a view transition (on purpose: Next restores the page
    // from its cache). So this holds Next's handler back, names the old page, starts the transition, and inside the
    // browser's update lets the same event through to Next; React then renders the page within it.
    const onPopState = (event: PopStateEvent) => {
      if (redispatching) return;
      scrolls.set(currentPath, lastY);
      const to = parse(location.pathname), from = parse(currentPath);
      const animate = to.path !== from.path && !!document.startViewTransition && !prefersReducedMotion() && !!(event.state as { __NA?: boolean } | null)?.__NA;
      if (!animate) {
        pending = { kind: "pop", from: currentPath, named: false, morphed: false };
        return;
      }
      event.stopImmediatePropagation();
      const morphed = nameOldPage(from, to, null);
      pending = { kind: "pop", from: currentPath, named: true, morphed };
      const state = event.state;
      // When the re-dispatched pop makes React start a view transition of its own, that one supersedes this
      // (this one is skipped) and snapshots the old page with the names set above; either way the painting moves.
      const transition = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            popCommitted = resolve;
            setTimeout(resolve, 1500); // a page that isn't in the cache must not hold the screen still
            redispatching = true;
            try {
              window.dispatchEvent(new PopStateEvent("popstate", { state }));
            } finally {
              redispatching = false;
            }
          })
      );
      transition.finished.finally(() => {
        popCommitted = null;
        clearNames();
      });
    };

    let currentPath = here();
    const done = (path: string) => {
      clearTimeout(timer);
      setLoading(false);
      currentPath = path;
    };
    trackDone = done;
    document.addEventListener("click", onClick, true);
    // Capture listeners on the window run before Next's own, so this sees Back and Forward first.
    window.addEventListener("popstate", onPopState, true);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState, true);
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <Commit path={path} onDone={trackDone} />
      {/* Makes React start a view transition on every page change; the paintings' names are set above. */}
      <ViewTransition key={path} enter="vt-key" exit="vt-key" default="none">
        <span className="vt-key" aria-hidden="true" />
      </ViewTransition>
      <div className={`nav-progress${loading ? " on" : ""}`} aria-hidden="true" />
    </>
  );
}

let trackDone: (path: string) => void = () => {};
