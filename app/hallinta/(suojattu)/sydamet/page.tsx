import { HeartsList, type HeartGroup } from "@/components/cms/hearts/hearts-list";
import { cmsArtworkCards } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { listHeartsForCms } from "@/lib/hearts/repo";
import { t } from "@/lib/labels";

// Who wants what. The names are shown only here, to her.
export default cmsPage(async ({ session }) => {
  const [hearts, cards] = await Promise.all([listHeartsForCms(db(), session.userId), cmsArtworkCards(db())]);
  const byId = new Map(cards.map((card) => [card.id, card]));
  const groups: HeartGroup[] = [];
  for (const heart of hearts) {
    const artwork = byId.get(heart.artwork_id);
    if (!artwork) continue;
    let group = groups.find((g) => g.artwork.id === artwork.id);
    if (!group) {
      group = { artwork, givenTo: heart.given_to, hearts: [] };
      groups.push(group);
    }
    group.hearts.push({ id: heart.id, name: heart.name, when: formatDateTime(heart.created_at), isNew: heart.isNew });
  }
  const fresh = hearts.filter((heart) => heart.isNew).length;
  return (
    <>
      <h1>{t.studio.hearts.title}</h1>
      <p>{t.studio.hearts.lead}</p>
      {fresh ? <p className="hint">{t.studio.hearts.newSince(fresh)}</p> : null}
      {groups.length === 0 ? <p className="hint">{t.studio.hearts.none}</p> : <HeartsList groups={groups} />}
    </>
  );
});
