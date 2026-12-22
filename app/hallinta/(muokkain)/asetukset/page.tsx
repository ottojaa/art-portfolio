import { LookEditor } from "@/components/cms/builder/look-editor";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { defaultSettings, type SiteSettings } from "@/lib/documents/content";
import { documentForEditor, draftMenu, ensureCoreDocuments, SETTINGS_SLUG } from "@/lib/documents/repo";
import { publicArtworkCards } from "@/lib/public/queries";

// The site's look, beside the site itself.
export default cmsPage(async () => {
  await ensureCoreDocuments(db());
  const [look, menu, works] = await Promise.all([documentForEditor(db(), { slug: SETTINGS_SLUG }), draftMenu(db()), publicArtworkCards(db())]);
  return (
    <LookEditor
      key={look!.id}
      look={{ ...look!, draft: look!.draft as SiteSettings, published: look!.published as SiteSettings | null }}
      defaults={defaultSettings()}
      menu={menu.map(({ slug, title }) => ({ slug, title }))}
      works={works.map(({ slug, title }) => ({ slug, title }))}
    />
  );
});
