"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { t } from "@/lib/labels";

export interface NavPage {
  slug: string;
  title: string;
}

/** The site's name and its menu. It gets a pale background once the page scrolls under it. */
export function SiteHeader({ siteName, pages, path: givenPath }: { siteName: string; pages: NavPage[]; path?: string }) {
  const routerPath = usePathname();
  const path = givenPath ?? routerPath;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 8);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);
  const current = (href: string) => (href === "/teokset" ? path === href || path.startsWith("/teokset/") : path === href) || undefined;
  return (
    <header className={`site-head${scrolled ? " scrolled" : ""}`}>
      <Link className="brand" href="/" aria-current={path === "/" ? "page" : undefined}>
        {siteName}
      </Link>
      <nav aria-label={t.site.mainNav}>
        <Link href="/teokset" aria-current={current("/teokset") ? "page" : undefined}>
          {t.site.works}
        </Link>
        {pages.map((page) => (
          <Link key={page.slug} href={`/${page.slug}`} aria-current={current(`/${page.slug}`) ? "page" : undefined}>
            {page.title}
          </Link>
        ))}
      </nav>
    </header>
  );
}
