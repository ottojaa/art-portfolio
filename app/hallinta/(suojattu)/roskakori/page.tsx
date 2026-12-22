import { ArtworkPicture } from "@/components/cms/artwork-picture";
import { Icon } from "@/components/cms/icons";
import { Notice } from "@/components/cms/notice";
import page from "@/components/cms/page.module.css";
import { cmsArtworkCards, cmsBinnedPhotos } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import type { PageContent } from "@/lib/documents/content";
import { listPages, parseContent } from "@/lib/documents/repo";
import { formatDateTime } from "@/lib/format";
import { t } from "@/lib/labels";
import { binArtworkAction, binPhotoAction } from "../../_actions/artworks";
import { binPageAction } from "../../_actions/documents";
import styles from "./bin.module.css";

const b = t.studio.bin;

function Restore({ action, fields, label }: { action: (form: FormData) => Promise<void>; fields: Record<string, string>; label: string }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" aria-label={label}>
        <Icon name="restore" size={18} />
        {b.restore}
      </button>
    </form>
  );
}

// Nothing here is ever erased; everything can be brought back.
export default cmsPage(async ({ searchParams }) => {
  const [artworks, photos, pages] = await Promise.all([cmsArtworkCards(db(), { inBin: true }), cmsBinnedPhotos(db()), listPages(db(), true)]);
  const empty = artworks.length + photos.length + pages.length === 0;
  return (
    <>
      <h1>{b.title}</h1>
      <p>{b.lead}</p>
      <Notice search={await searchParams} />
      {empty ? <p className={styles.empty}>{b.empty}</p> : null}

      {artworks.length ? (
        <section className={page.section} aria-labelledby="roskakori-teokset">
          <h2 id="roskakori-teokset">{b.artworks}</h2>
          <ul className={styles.items}>
            {artworks.map((artwork) => (
              <li key={artwork.id} className={styles.item}>
                <span className={styles.mat}>{artwork.picture ? <ArtworkPicture picture={artwork.picture} sizes="120px" className={styles.picture} fit /> : <Icon name="image" />}</span>
                <span className={styles.text}>
                  <span className={styles.title}>{artwork.title}</span>
                  <span className="hint">{b.since(formatDateTime(artwork.deletedAt!))}</span>
                </span>
                <Restore action={binArtworkAction} fields={{ id: artwork.id, inBin: "0" }} label={`${b.restore}: ${artwork.title}`} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {photos.length ? (
        <section className={page.section} aria-labelledby="roskakori-kuvat">
          <h2 id="roskakori-kuvat">{b.photos}</h2>
          <ul className={styles.items}>
            {photos.map((photo) => (
              <li key={photo.id} className={styles.item}>
                <span className={styles.mat}>{photo.picture ? <ArtworkPicture picture={photo.picture} sizes="120px" className={styles.picture} fit /> : <Icon name="image" />}</span>
                <span className={styles.text}>
                  <span className={styles.title}>{b.photoOf(photo.artworkTitle)}</span>
                  <span className="hint">{b.since(formatDateTime(photo.deletedAt))}</span>
                </span>
                <Restore action={binPhotoAction} fields={{ photoId: photo.id, artworkId: photo.artworkId, inBin: "0" }} label={`${b.restore}: ${b.photoOf(photo.artworkTitle)}`} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pages.length ? (
        <section className={page.section} aria-labelledby="roskakori-sivut">
          <h2 id="roskakori-sivut">{b.pages}</h2>
          <ul className={styles.items}>
            {pages.map((p) => {
              const title = (parseContent(p.kind, p.draft) as PageContent).title || p.slug;
              return (
                <li key={p.id} className={styles.item}>
                  <span className={styles.mat}>
                    <Icon name="pages" />
                  </span>
                  <span className={styles.text}>
                    <span className={styles.title}>{title}</span>
                  </span>
                  <Restore action={binPageAction} fields={{ id: p.id, inBin: "0" }} label={`${b.restore}: ${title}`} />
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
});
