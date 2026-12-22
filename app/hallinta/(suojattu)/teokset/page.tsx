import Link from "next/link";
import { ArtworkList } from "@/components/cms/artworks/artwork-list";
import { Icon } from "@/components/cms/icons";
import { Notice } from "@/components/cms/notice";
import page from "@/components/cms/page.module.css";
import { cmsArtworkCards } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";

export default cmsPage(async ({ searchParams }) => {
  const cards = await cmsArtworkCards(db());
  return (
    <>
      <header className={page.head}>
        <div>
          <h1>{t.cms.artworks}</h1>
          <p className="hint">{t.studio.list.count(cards.length)}</p>
        </div>
        <Link href="/hallinta/teokset/uusi" className="button primary">
          <Icon name="plus" />
          {t.studio.nav.add}
        </Link>
      </header>
      <Notice search={await searchParams} />
      <ArtworkList cards={cards} />
    </>
  );
});
