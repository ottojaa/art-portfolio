import Link from "next/link";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { listHeartsForCms } from "@/lib/hearts/repo";
import { t } from "@/lib/labels";
import { markHeartsSeenAction } from "../../_actions/hearts";

// Who wants what. The names are shown only here, to her.
export default cmsPage(async ({ session }) => {
  const hearts = await listHeartsForCms(db(), session.userId);
  const fresh = hearts.filter((heart) => heart.isNew).length;
  return (
    <>
      <h1>{t.cms.hearts}</h1>
      {fresh ? (
        <form action={markHeartsSeenAction}>
          {t.cms.newHearts(fresh)} <button type="submit">{t.cms.markSeen}</button>
        </form>
      ) : null}
      {hearts.length === 0 ? <p>{t.cms.noHearts}</p> : null}
      <table>
        <thead>
          <tr>
            <th>{t.cms.artworks}</th>
            <th>{t.cms.heartFrom}</th>
            <th>{t.cms.heartWhen}</th>
            <th>{t.artwork.given}</th>
          </tr>
        </thead>
        <tbody>
          {hearts.map((heart) => (
            <tr key={heart.id}>
              <td><Link href={`/hallinta/teokset/${heart.artwork_id}`}>{heart.title}</Link></td>
              <td>{heart.isNew ? <strong>{heart.name} ({t.cms.isNew})</strong> : heart.name}</td>
              <td>{formatDateTime(heart.created_at)}</td>
              <td>{heart.given ? heart.given_to ?? t.artwork.given : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
});
