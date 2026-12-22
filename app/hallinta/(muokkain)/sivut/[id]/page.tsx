import { notFound } from "next/navigation";
import { PageEditor } from "@/components/cms/builder/page-editor";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { defaultSettings, type PageContent, type SiteSettings } from "@/lib/documents/content";
import { documentForEditor, ensureCoreDocuments, pagesForEditor, SETTINGS_SLUG } from "@/lib/documents/repo";
import { publicArtworkCards } from "@/lib/public/queries";

// The page editor: the page as it will look, and the panel that changes it.
export default cmsPage(async ({ params }) => {
  await ensureCoreDocuments(db());
  const { id } = await params;
  const page = typeof id === "string" ? await documentForEditor(db(), { id }).catch(() => undefined) : undefined;
  if (!page || page.deleted || page.kind === "settings") notFound();
  const [look, pages, works, newest] = await Promise.all([
    documentForEditor(db(), { slug: SETTINGS_SLUG }),
    pagesForEditor(db()),
    publicArtworkCards(db()),
    publicArtworkCards(db(), { newestFirst: true })
  ]);
  return (
    <PageEditor
      key={page.id}
      page={{ ...page, kind: page.kind, draft: page.draft as PageContent, published: page.published as PageContent | null, versions: page.versions }}
      look={{ id: look!.id, revision: look!.revision, draft: look!.draft as SiteSettings, published: look!.published as SiteSettings | null, defaults: defaultSettings() }}
      pages={pages}
      works={works}
      newest={newest}
    />
  );
});
