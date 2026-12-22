import type { ReactNode } from "react";
import { ChangeName, HeartDialog, Toast } from "@/components/public/heart-dialog";
import { SiteEffects } from "@/components/public/site-effects";
import { SiteHeader } from "@/components/public/site-header";
import { TransitionDirector } from "@/components/public/transitions";
import { Viewer } from "@/components/public/viewer";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { publicPageLinks } from "@/lib/public/queries";
import { loadSiteData } from "@/lib/public/site-data";
import "./styles/base.css";
import "./styles/sali.css";
import "./styles/heroes.css";
import "./styles/versions.css";
import "./styles/r4.css";
import "./styles/site.css";

// Without script nothing waits to be revealed.
const NO_SCRIPT = "[data-reveal]{opacity:1!important;transform:none!important;clip-path:none!important}";
// What is on the first screen starts rising at first paint, not once the page's script has woken up (seconds later on
// a slow phone, which held back the largest paint). It runs as the HTML arrives; the rest waits for SiteEffects.
// The data-seen it sets is there before React hydrates, so every [data-reveal] element says suppressHydrationWarning.
const FIRST_SCREEN =
  "document.querySelectorAll('#sisalto [data-reveal]').forEach(function(e){if(e.getBoundingClientRect().top<innerHeight*.92)e.setAttribute('data-seen','')})";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [{ settings }, pages] = await Promise.all([loadSiteData(), publicPageLinks(db())]);
  return (
    <div className="site" data-ver={settings.colourVersion} data-stripe={settings.stripe ? "" : undefined}>
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <a className="skip" href="#sisalto">
        {t.site.skipToContent}
      </a>
      <SiteHeader siteName={settings.siteName} pages={pages} />
      <main id="sisalto" className="site-main" tabIndex={-1}>
        {children}
      </main>
      <script dangerouslySetInnerHTML={{ __html: FIRST_SCREEN }} />
      <TransitionDirector />
      <footer className="site-foot">
        <p>
          {settings.artist} · {t.site.footerTagline}
        </p>
        <p>
          <ChangeName />
        </p>
      </footer>
      <HeartDialog />
      <Toast />
      <Viewer version={settings.colourVersion} stripe={settings.stripe} />
      <SiteEffects />
    </div>
  );
}
