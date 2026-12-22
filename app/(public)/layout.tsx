import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { publicPageLinks, publicSettings } from "@/lib/public/queries";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [settings, pages] = await Promise.all([publicSettings(db()), publicPageLinks(db())]);
  return (
    <>
      <a href="#sisalto">{t.site.skipToContent}</a>
      <header>
        <p style={{ fontFamily: "var(--font-serif)", fontSize: "2rem", margin: 0 }}>
          <Link href="/">{settings.siteName}</Link>
        </p>
        <nav>
          <Link href="/">{t.site.home}</Link> · <Link href="/teokset">{t.site.allWorks}</Link>
          {pages.map((page) => (
            <span key={page.slug}>
              {" · "}
              <Link href={`/${page.slug}`}>{page.title}</Link>
            </span>
          ))}
        </nav>
      </header>
      <main id="sisalto">{children}</main>
    </>
  );
}
