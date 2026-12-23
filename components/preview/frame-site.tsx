"use client";

// The site as the CMS's editors and its preview draw it, inside an iframe: the public site's own frame and pages,
// from data she hasn't published. In edit mode the editor around the frame sends its unsaved state on every change,
// a tap on a section selects it, and nothing navigates. In browsing mode (the preview) links stay inside the preview
// and hearts do nothing. Only signed-in people ever load this; the public pages never do.
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { HeartDialog, Toast } from "@/components/public/heart-dialog";
import { heartStore } from "@/components/public/heart-store";
import type { NavPage } from "@/components/public/site-header";
import { SiteEffects } from "@/components/public/site-effects";
import { Viewer } from "@/components/public/viewer";
import { ArtworkView } from "@/components/site/artwork-view";
import { HomeView, TextPageView } from "@/components/site/page-views";
import { WorksView } from "@/components/site/works-view";
import { SiteFrame } from "@/components/site/site-frame";
import type { SiteSettings } from "@/lib/documents/content";
import { te } from "@/lib/labels";
import { renderBlockList } from "@/lib/public/render-blocks";
import type { PublicArtworkCard } from "@/lib/public/types";
import { framePath, FRAME_ROOT, type EditorMessage, type FrameMessage, type FrameView } from "./protocol";

export interface FrameData {
  settings: SiteSettings;
  menu: NavPage[];
  works: PublicArtworkCard[];
  newest: PublicArtworkCard[];
  view: FrameView;
}

// Edit mode: changes show at once (no rise into view), sections can be pointed at, and the selected one is outlined.
const EDIT_CSS = `[data-reveal]{opacity:1!important;transform:none!important;clip-path:none!important;transition:none!important}
[data-edit-block]{cursor:pointer;outline-offset:-4px}
[data-edit-block]:hover{outline:2px dashed rgb(29 79 196 / .7)}
[data-edit-block][data-edit-selected]{outline:4px solid #1d4fc4}
.site-main a,.site-head a,.site-main button{cursor:inherit}`;

const viewPath = (view: FrameView) =>
  view.kind === "home" ? "/" : view.kind === "page" ? `/${view.slug}` : view.kind === "works" ? "/teokset" : `/teokset/${view.work.slug}`;

const toEditor = (message: FrameMessage) => window.parent.postMessage(message, location.origin);

export function FrameSite({ initial, edit }: { initial: FrameData; edit: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [version, setVersion] = useState<SiteSettings["colourVersion"] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);

  // The editor's state, as it changes.
  useEffect(() => {
    if (!edit) return;
    const onMessage = (event: MessageEvent<EditorMessage>) => {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.to !== "frame") return;
      const m = event.data;
      setData((current) => {
        let view = current.view;
        if (m.content && (view.kind === "home" || view.kind === "page")) view = { ...view, content: m.content };
        if (m.work && view.kind === "artwork") view = { ...view, work: m.work };
        return { ...current, settings: m.settings ?? current.settings, menu: m.menu ?? current.menu, view };
      });
      if (m.version !== undefined) setVersion(m.version);
      if (m.selected !== undefined) setSelected(m.selected);
      setGeneration((g) => g + 1);
    };
    window.addEventListener("message", onMessage);
    toEditor({ to: "editor", type: "ready" });
    return () => window.removeEventListener("message", onMessage);
  }, [edit]);

  const settings = useMemo(() => (version ? { ...data.settings, colourVersion: version } : data.settings), [data.settings, version]);
  const site = useMemo(() => ({ settings, works: data.works, newest: data.newest }), [settings, data.works, data.newest]);
  const view = data.view;
  const blocks = view.kind === "home" || view.kind === "page" ? view.content.blocks : null;
  const rendered = useMemo(() => (blocks ? renderBlockList(blocks, site) : null), [blocks, site]);

  // Each drawn block's element carries its id, so a tap can say which section it was. A block draws one element, in
  // order, after the page's hidden heading.
  useLayoutEffect(() => {
    if (!edit || !rendered) return;
    const main = document.querySelector(".site-main");
    const parent = view.kind === "page" ? main?.querySelector(".p-page") : main;
    if (!parent) return;
    const elements = [...parent.children].filter((el) => !el.classList.contains("sr-only"));
    elements.forEach((el, i) => {
      const id = rendered[i]?.id;
      if (id) (el as HTMLElement).dataset.editBlock = id;
      else delete (el as HTMLElement).dataset.editBlock;
      if (id && id === selected) (el as HTMLElement).dataset.editSelected = "";
      else delete (el as HTMLElement).dataset.editSelected;
    });
  });

  // The selected section comes into view when the editor selects it.
  useEffect(() => {
    if (!edit || !selected) return;
    const el = document.querySelector<HTMLElement>(`[data-edit-block="${CSS.escape(selected)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight * 0.6) {
      el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [edit, selected]);

  // Taps: in edit mode they select a section and go nowhere; in the preview, links stay inside it.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (edit) {
        if (target.closest("dialog, .menu-btn, .menu-veil")) return;
        const block = target.closest<HTMLElement>("[data-edit-block]");
        if (target.closest("a, button, .site-main, .site-head")) event.preventDefault();
        event.stopPropagation();
        if (block?.dataset.editBlock) {
          setSelected(block.dataset.editBlock);
          toEditor({ to: "editor", type: "select", id: block.dataset.editBlock });
        }
        return;
      }
      if (target.closest(".heart")) {
        event.preventDefault();
        event.stopPropagation();
        heartStore.toast(te.preview.noHearts);
        return;
      }
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || /^\/(hallinta|kuvat|api)(\/|$)/.test(url.pathname)) return;
      event.preventDefault();
      router.push(framePath(url.pathname) + url.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [edit, router]);

  useEffect(() => {
    if (!edit) toEditor({ to: "editor", type: "navigated", path: location.pathname.slice(FRAME_ROOT.length) || "/" });
  }, [edit, view]);

  // The site's frame is the body's own child, as on the public pages (their styles say `body > .site`).
  return (
      <SiteFrame
        settings={settings}
        pages={data.menu}
        path={viewPath(view)}
        start={edit ? <style>{EDIT_CSS}</style> : null}
        end={
          <>
            <HeartDialog />
            <Toast />
            {edit ? null : <Viewer version={settings.colourVersion} stripe={settings.stripe} />}
            {/* Valo's light follows what is on the page: drawn again whenever the page changes. */}
            <SiteEffects key={`${settings.colourVersion}:${generation}`} />
          </>
        }
      >
        {view.kind === "home" ? (
          <HomeView content={view.content} site={site} rendered={rendered ?? []} />
        ) : view.kind === "page" ? (
          <TextPageView content={view.content} site={site} rendered={rendered ?? []} />
        ) : view.kind === "works" ? (
          <WorksView site={site} picked={view.picked} />
        ) : (
          <ArtworkView work={view.work} site={site} />
        )}
      </SiteFrame>
  );
}
