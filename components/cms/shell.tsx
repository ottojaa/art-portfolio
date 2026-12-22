"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOutAction } from "@/app/hallinta/_actions/auth";
import { t } from "@/lib/labels";
import { Icon, type IconName } from "./icons";
import styles from "./shell.module.css";

const s = t.studio.nav;

interface Item {
  href: string;
  label: string;
  icon: IconName;
}

const main: Item[] = [
  { href: "/hallinta", label: s.home, icon: "home" },
  { href: "/hallinta/teokset", label: s.artworks, icon: "artworks" },
  { href: "/hallinta/sydamet", label: s.hearts, icon: "heart" }
];
const other: Item[] = [
  { href: "/hallinta/sivut", label: s.pages, icon: "pages" },
  { href: "/hallinta/asetukset", label: s.settings, icon: "settings" },
  { href: "/hallinta/roskakori", label: s.bin, icon: "bin" },
  { href: "/hallinta/salasana", label: s.password, icon: "key" }
];

function isCurrent(pathname: string, href: string) {
  if (href === "/hallinta") return pathname === "/hallinta";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, className, onNavigate }: { item: Item; className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const current = isCurrent(pathname, item.href) && !(item.href === "/hallinta/teokset" && pathname === "/hallinta/teokset/uusi");
  return (
    <Link href={item.href} className={className} aria-current={current ? "page" : undefined} onClick={onNavigate}>
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </Link>
  );
}

function SignOut({ className }: { className?: string }) {
  return (
    <form action={signOutAction}>
      <button type="submit" className={className}>
        <Icon name="signOut" />
        <span>{s.signOut}</span>
      </button>
    </form>
  );
}

/** The CMS frame: a sidebar on a computer, a bar of big tabs at the thumb on a phone. */
export function Shell({ siteName, username, children }: { siteName: string; username: string; children: ReactNode }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (moreOpen && !d.open) d.showModal();
    if (!moreOpen && d.open) d.close();
  }, [moreOpen]);
  // Moving to another page closes the sheet.
  const [sheetPath, setSheetPath] = useState(pathname);
  if (sheetPath !== pathname) {
    setSheetPath(pathname);
    setMoreOpen(false);
  }
  const addCurrent = pathname === "/hallinta/teokset/uusi";

  return (
    <div className={`cms ${styles.app}`}>
      <a href="#sisalto" className={styles.skip}>
        {t.site.skipToContent}
      </a>
      <nav className={styles.sidebar} aria-label={s.label}>
        <Link href="/hallinta" className={styles.brand}>
          {siteName}
        </Link>
        <Link href="/hallinta/teokset/uusi" className={`${styles.addButton} button primary`} aria-current={addCurrent ? "page" : undefined}>
          <Icon name="plus" />
          <span>{s.add}</span>
        </Link>
        <ul className={styles.sideList}>
          {[...main, ...other].map((item) => (
            <li key={item.href}>
              <NavLink item={item} className={styles.sideLink} />
            </li>
          ))}
        </ul>
        <div className={styles.sideFoot}>
          <p className={styles.who}>{t.cms.signedInAs(username)}</p>
          <a href="/" className={styles.sideLink} target="_blank" rel="noreferrer">
            <Icon name="external" />
            <span>{s.publicSite}</span>
          </a>
          <SignOut className={styles.sideLink} />
        </div>
      </nav>

      <main id="sisalto" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <nav className={styles.tabbar} aria-label={s.label}>
        <NavLink item={main[0]!} className={styles.tab} />
        <NavLink item={main[1]!} className={styles.tab} />
        <Link href="/hallinta/teokset/uusi" className={`${styles.tab} ${styles.tabAdd}`} aria-current={addCurrent ? "page" : undefined}>
          <span className={styles.tabAddIcon}>
            <Icon name="plus" size={26} />
          </span>
          <span>{s.add}</span>
        </Link>
        <NavLink item={main[2]!} className={styles.tab} />
        <button
          type="button"
          className={styles.tab}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-current={other.some((item) => isCurrent(pathname, item.href)) ? "page" : undefined}
          onClick={() => setMoreOpen(true)}
        >
          <Icon name="more" />
          <span>{s.more}</span>
        </button>
      </nav>

      <dialog ref={dialog} className={styles.sheet} aria-label={s.more} onClose={() => setMoreOpen(false)} onClick={(e) => e.target === e.currentTarget && setMoreOpen(false)}>
        <div className={styles.sheetBody}>
          <div className={styles.sheetHead}>
            <p className={styles.who}>{t.cms.signedInAs(username)}</p>
            <button type="button" className="quiet" onClick={() => setMoreOpen(false)}>
              <Icon name="close" />
              <span className="visually-hidden">{s.close}</span>
            </button>
          </div>
          <ul className={styles.sheetList}>
            {other.map((item) => (
              <li key={item.href}>
                <NavLink item={item} className={styles.sheetLink} onNavigate={() => setMoreOpen(false)} />
              </li>
            ))}
            <li>
              <a href="/" className={styles.sheetLink} target="_blank" rel="noreferrer">
                <Icon name="external" />
                <span>{s.publicSite}</span>
              </a>
            </li>
            <li>
              <SignOut className={styles.sheetLink} />
            </li>
          </ul>
        </div>
      </dialog>
    </div>
  );
}
