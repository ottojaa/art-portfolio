import Link from "next/link";
import { Notice } from "@/components/cms/notice";
import { listArtworksForCms } from "@/lib/artworks/repo";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { createArtworkAction, moveArtworkAction } from "../../_actions/artworks";

export default cmsPage(async ({ searchParams }) => {
  const artworks = await listArtworksForCms(db());
  return (
    <>
      <h1>{t.cms.artworks}</h1>
      <Notice search={await searchParams} />
      <form action={createArtworkAction}>
        <label>
          {t.artwork.title} <input name="title" required maxLength={200} />
        </label>{" "}
        <button type="submit">{t.cms.newArtwork}</button>
      </form>
      <ol>
        {artworks.map((artwork) => (
          <li key={artwork.id}>
            <Link href={`/hallinta/teokset/${artwork.id}`}>{artwork.title}</Link> ({t.artwork.statuses[artwork.status]}
            {artwork.given ? `, ${t.artwork.given}` : ""}){" "}
            <form action={moveArtworkAction} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={artwork.id} />
              <button name="direction" value="up">{t.cms.moveUp}</button>
              <button name="direction" value="down">{t.cms.moveDown}</button>
            </form>
          </li>
        ))}
      </ol>
    </>
  );
});
