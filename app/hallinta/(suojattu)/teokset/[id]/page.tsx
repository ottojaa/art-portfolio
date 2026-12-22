import { notFound } from "next/navigation";
import { ArtworkEditor } from "@/components/cms/editor/editor";
import { Notice } from "@/components/cms/notice";
import { artworkSuggestions, cmsArtwork } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { draftMenu, draftSettings } from "@/lib/documents/repo";

export default cmsPage(async ({ params, searchParams }) => {
  const { id } = await params;
  const artwork = typeof id === "string" ? await cmsArtwork(db(), id).catch(() => undefined) : undefined;
  if (!artwork || artwork.deletedAt) notFound();
  const [suggestions, site, menu] = await Promise.all([artworkSuggestions(db()), draftSettings(db()), draftMenu(db())]);
  return (
    <>
      <Notice search={await searchParams} />
      <ArtworkEditor key={artwork.id} artwork={artwork} suggestions={suggestions} site={site} menu={menu.map(({ slug, title }) => ({ slug, title }))} />
    </>
  );
});
