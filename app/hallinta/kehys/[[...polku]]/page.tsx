import { notFound } from "next/navigation";
import { FrameSite, type FrameData } from "@/components/preview/frame-site";
import type { FrameView } from "@/components/preview/protocol";
import { cmsArtworkBySlug } from "@/lib/artworks/cms-view";
import { previewArtwork } from "@/lib/artworks/preview";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import type { PageContent } from "@/lib/documents/content";
import { draftMenu, draftSettings, ensureCoreDocuments, HOME_SLUG, parseContent } from "@/lib/documents/repo";
import { publicArtworkCards } from "@/lib/public/queries";
import { parseWorksView } from "@/lib/public/works-query";

/** A page's draft by its address; not one in the bin. */
async function draftPage(slug: string): Promise<PageContent | undefined> {
  const row = await db()
    .selectFrom("documents")
    .select(["kind", "draft"])
    .where("slug", "=", slug)
    .where("kind", "in", ["home", "page"])
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  return row ? (parseContent(row.kind, row.draft) as PageContent) : undefined;
}

async function viewFor(path: string[], search: Record<string, string | string[] | undefined>): Promise<FrameView | undefined> {
  const [first, second, ...rest] = path.map(decodeURIComponent);
  if (rest.length) return undefined;
  if (!first) return { kind: "home", content: (await draftPage(HOME_SLUG))! };
  if (first === "teokset" && !second) return { kind: "works", picked: parseWorksView(search).colours };
  if (first === "teokset" && second) {
    const artwork = await cmsArtworkBySlug(db(), second);
    return artwork ? { kind: "artwork", work: previewArtwork(artwork, artwork.input) } : undefined;
  }
  if (second || first === HOME_SLUG) return undefined;
  const content = await draftPage(first);
  return content ? { kind: "page", slug: first, content } : undefined;
}

// The site as it will be: her drafts of the pages, the menu and the look, and the published works (a work's own page
// as its Julkaise would make it). `?muokkaa=1` is the editors' mode, driven by the editor around the frame.
export default cmsPage(async ({ params, searchParams }) => {
  await ensureCoreDocuments(db());
  const [{ polku }, search] = await Promise.all([params, searchParams]);
  const path = Array.isArray(polku) ? polku : [];
  const [view, settings, menu, works, newest] = await Promise.all([
    viewFor(path, search),
    draftSettings(db()),
    draftMenu(db()),
    publicArtworkCards(db()),
    publicArtworkCards(db(), { newestFirst: true })
  ]);
  if (!view) notFound();
  const initial: FrameData = { settings, menu: menu.map(({ slug, title }) => ({ slug, title })), works, newest, view };
  return <FrameSite key={path.join("/")} initial={initial} edit={search.muokkaa === "1"} />;
});
