import Link from "next/link";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { listHeartsForCms } from "@/lib/hearts/repo";
import { t } from "@/lib/labels";

export default cmsPage(async ({ session }) => {
  const hearts = await listHeartsForCms(db(), session.userId);
  const fresh = hearts.filter((heart) => heart.isNew).length;
  return (
    <>
      <h1>{t.cms.title}</h1>
      {fresh ? (
        <p>
          <Link href="/hallinta/sydamet">{t.cms.newHearts(fresh)}</Link>
        </p>
      ) : null}
      <ul>
        <li>
          <Link href="/hallinta/teokset">{t.cms.artworks}</Link>
        </li>
        <li>
          <Link href="/hallinta/sivut">{t.cms.pages}</Link>
        </li>
        <li>
          <Link href="/hallinta/asetukset">{t.cms.settings}</Link>
        </li>
      </ul>
    </>
  );
});
