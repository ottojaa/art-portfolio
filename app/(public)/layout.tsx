import type { ReactNode } from "react";
import { fitHeader } from "@/components/public/fit-header";
import { HeartDialog, Toast } from "@/components/public/heart-dialog";
import { SiteEffects } from "@/components/public/site-effects";
import { TransitionDirector } from "@/components/public/transitions";
import { Viewer } from "@/components/public/viewer";
import { SiteFrame } from "@/components/site/site-frame";
import { db } from "@/lib/db";
import { publicPageLinks } from "@/lib/public/queries";
import { loadSiteData } from "@/lib/public/site-data";
import "./styles/base.css";
import "./styles/sali.css";
import "./styles/heroes.css";
import "./styles/versions.css";
import "./styles/r4.css";
import "./styles/site.css";

// Without script nothing waits to be revealed, and a menu too long for the header's line goes on to the next.
const NO_SCRIPT =
  "[data-reveal]{opacity:1!important;transform:none!important;clip-path:none!important}.site-head,.nav-links{flex-wrap:wrap}.site-head nav{flex-shrink:1!important}";
// The header with its whole menu or with a menu button: decided as the HTML arrives, so it is never seen changing.
const FIT_HEADER = `(${fitHeader.toString()})(document.querySelector(".site-head"))`;
// What is on the first screen starts rising at first paint, not once the page's script has woken up (seconds later on
// a slow phone, which held back the largest paint). It runs as the HTML arrives; the rest waits for SiteEffects.
// The data-seen it sets is there before React hydrates, so every [data-reveal] element says suppressHydrationWarning.
const FIRST_SCREEN =
  "document.querySelectorAll('#sisalto [data-reveal]').forEach(function(e){if(e.getBoundingClientRect().top<innerHeight*.92)e.setAttribute('data-seen','')})";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const [{ settings }, pages] = await Promise.all([loadSiteData(), publicPageLinks(db())]);
  return (
    <SiteFrame
      settings={settings}
      pages={pages}
      start={
        <noscript>
          <style>{NO_SCRIPT}</style>
        </noscript>
      }
      afterHeader={<script dangerouslySetInnerHTML={{ __html: FIT_HEADER }} />}
      afterMain={
        <>
          <script dangerouslySetInnerHTML={{ __html: FIRST_SCREEN }} />
          <TransitionDirector />
        </>
      }
      end={
        <>
          <HeartDialog />
          <Toast />
          <Viewer version={settings.colourVersion} stripe={settings.stripe} />
          <SiteEffects />
        </>
      }
    >
      {children}
    </SiteFrame>
  );
}
