"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/lib/labels";
import { fitHeader } from "./fit-header";

export interface NavPage {
  slug: string;
  title: string;
}

/**
 * The site's name and its menu. It gets a pale background once the page scrolls under it. When the name and the menu
 * don't fit on one line, the menu waits behind a button and opens over the page.
 */
export function SiteHeader({ siteName, pages, path: givenPath }: { siteName: string; pages: NavPage[]; path?: string }) {
  const routerPath = usePathname();
  const path = givenPath ?? routerPath;
  const [scrolled, setScrolled] = useState(false);
  // The page the menu was opened on: going to another page closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const close = () => setOpenOn(null);
  const head = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const linksId = useId();

  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 8);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  // Fits or not: again whenever the words, the window or the letters' own width change.
  useLayoutEffect(() => {
    const el = head.current;
    const brand = el?.querySelector<HTMLElement>(".brand");
    if (!el || !brand) return;
    const widths = () => `${el.clientWidth} ${brand.offsetWidth}`;
    let measured = "";
    const fit = () => {
      fitHeader(el);
      measured = widths();
      if (!el.hasAttribute("data-menu")) setOpenOn(null);
    };
    fit();
    const observer = new ResizeObserver(() => widths() !== measured && fit());
    observer.observe(el);
    observer.observe(brand);
    let gone = false;
    void document.fonts.ready.then(() => !gone && fit());
    return () => {
      gone = true;
      observer.disconnect();
    };
  }, [siteName, pages]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenOn(null);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const current = (href: string) => (href === "/teokset" ? path === href || path.startsWith("/teokset/") : path === href) || undefined;
  return (
    // data-menu is set on the page itself, before React wakes up (fitHeader).
    <header ref={head} className={`site-head${scrolled || open ? " scrolled" : ""}${open ? " open" : ""}`} suppressHydrationWarning>
      <Link prefetch className="brand" href="/" aria-current={path === "/" ? "page" : undefined} onClick={close}>
        {siteName}
      </Link>
      {open ? <div className="menu-veil" aria-hidden="true" onClick={close} /> : null}
      <nav
        aria-label={t.site.mainNav}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close();
        }}
      >
        <button
          ref={button}
          type="button"
          className="menu-btn"
          aria-label={t.site.menu}
          aria-expanded={open}
          aria-controls={linksId}
          onClick={() => setOpenOn(open ? null : path)}
        >
          <span aria-hidden="true" />
        </button>
        <div id={linksId} className="nav-links" onClick={close}>
          <Link prefetch href="/teokset" aria-current={current("/teokset") ? "page" : undefined}>
            {t.site.works}
          </Link>
          {pages.map((page) => (
            <Link prefetch key={page.slug} href={`/${page.slug}`} aria-current={current(`/${page.slug}`) ? "page" : undefined}>
              {page.title}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
