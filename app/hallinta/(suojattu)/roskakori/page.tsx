import { Notice } from "@/components/cms/notice";
import { listArtworksForCms, listBinnedPhotos } from "@/lib/artworks/repo";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import type { PageContent } from "@/lib/documents/content";
import { listPages, parseContent } from "@/lib/documents/repo";
import { t } from "@/lib/labels";
import { binArtworkAction, binPhotoAction } from "../../_actions/artworks";
import { binPageAction } from "../../_actions/documents";

// Nothing here is ever erased; everything can be brought back.
export default cmsPage(async ({ searchParams }) => {
  const [artworks, photos, pages] = await Promise.all([listArtworksForCms(db(), true), listBinnedPhotos(db()), listPages(db(), true)]);
  const empty = artworks.length + photos.length + pages.length === 0;
  return (
    <>
      <h1>{t.cms.bin}</h1>
      <Notice search={await searchParams} />
      {empty ? <p>{t.cms.binEmpty}</p> : null}
      <ul>
        {artworks.map((artwork) => (
          <li key={artwork.id}>
            {t.cms.artworks}: {artwork.title}{" "}
            <form action={binArtworkAction} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={artwork.id} />
              <input type="hidden" name="inBin" value="0" />
              <button type="submit">{t.cms.restore}</button>
            </form>
          </li>
        ))}
        {photos.map((photo) => (
          <li key={photo.id}>
            {t.cms.photos}: {photo.title} / {photo.original_filename}{" "}
            <form action={binPhotoAction} style={{ display: "inline" }}>
              <input type="hidden" name="photoId" value={photo.id} />
              <input type="hidden" name="artworkId" value={photo.artwork_id} />
              <input type="hidden" name="inBin" value="0" />
              <button type="submit">{t.cms.restore}</button>
            </form>
          </li>
        ))}
        {pages.map((page) => (
          <li key={page.id}>
            {t.cms.pages}: {(parseContent(page.kind, page.draft) as PageContent).title || page.slug}{" "}
            <form action={binPageAction} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={page.id} />
              <input type="hidden" name="inBin" value="0" />
              <button type="submit">{t.cms.restore}</button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
});
