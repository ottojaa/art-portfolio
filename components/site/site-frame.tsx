import type { ReactNode } from "react";
import { ChangeName } from "@/components/public/heart-dialog";
import { SiteHeader, type NavPage } from "@/components/public/site-header";
import { artistName, type SiteSettings } from "@/lib/documents/content";
import { t } from "@/lib/labels";

/**
 * The site around every page: its colour version, the header with the menu, the page itself and the footer. The
 * public layout draws it from the published settings; the CMS's frame draws it from her unsaved ones.
 */
export function SiteFrame({
  settings,
  pages,
  path,
  start,
  afterHeader,
  afterMain,
  end,
  children
}: {
  settings: SiteSettings;
  pages: NavPage[];
  /** The page's address as the site knows it, when the browser's address is another one (the CMS's frame). */
  path?: string;
  start?: ReactNode;
  afterHeader?: ReactNode;
  afterMain?: ReactNode;
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="site" data-ver={settings.colourVersion} data-stripe={settings.stripe ? "" : undefined}>
      {start}
      <a className="skip" href="#sisalto">
        {t.site.skipToContent}
      </a>
      <SiteHeader siteName={settings.siteName} pages={pages} path={path} />
      {afterHeader}
      <main id="sisalto" className="site-main" tabIndex={-1}>
        {children}
      </main>
      {afterMain}
      <footer className="site-foot">
        <p>
          {artistName(settings) ? `${artistName(settings)} · ` : ""}
          {t.site.footerTagline}
        </p>
        <p>
          <ChangeName />
        </p>
      </footer>
      {end}
    </div>
  );
}
