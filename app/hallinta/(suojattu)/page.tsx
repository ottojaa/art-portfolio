import Link from "next/link";
import { FirstSteps } from "@/components/cms/first-steps";
import { Icon } from "@/components/cms/icons";
import page from "@/components/cms/page.module.css";
import { WorkTiles } from "@/components/cms/work-tiles";
import { cmsArtworkCards } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { firstSteps } from "@/lib/first-steps";
import { listHeartsForCms } from "@/lib/hearts/repo";
import { t, te } from "@/lib/labels";
import styles from "./home.module.css";

const h = t.studio.home;

// The first page answers "what now?": add a work, finish the drafts, see who has hearted what. On a new site it says
// hello first, with three steps to begin with.
export default cmsPage(async ({ session }) => {
  const [cards, hearts, steps] = await Promise.all([cmsArtworkCards(db()), listHeartsForCms(db(), session.userId), firstSteps(db(), session.userId)]);
  const drafts = cards.filter((c) => c.status === "draft");
  const waiting = cards.filter((c) => c.status === "published" && c.hasPending);
  const fresh = hearts.filter((heart) => heart.isNew);
  return (
    <>
      <h1>{steps ? te.firstSteps.greeting : h.greeting}</h1>
      {steps ? <FirstSteps steps={steps} /> : null}
      {/* Until there is a painting, the first step is this same button. */}
      {!steps || cards.length ? (
        <Link href="/hallinta/teokset/uusi" className={styles.add}>
          <span className={styles.addIcon}>
            <Icon name="plus" size={30} />
          </span>
          <span>
            <span className={styles.addTitle}>{h.addTitle}</span>
            <span className={styles.addHint}>{h.addHint}</span>
          </span>
        </Link>
      ) : null}

      {waiting.length ? (
        <section className={page.section} aria-labelledby="odottaa">
          <div className={page.sectionHead}>
            <h2 id="odottaa">{h.waiting}</h2>
          </div>
          <WorkTiles cards={waiting} />
        </section>
      ) : null}

      <section className={page.section} aria-labelledby="luonnokset">
        <div className={page.sectionHead}>
          <h2 id="luonnokset">{h.drafts}</h2>
          <Link href="/hallinta/teokset">{h.allArtworks}</Link>
        </div>
        {drafts.length ? (
          <>
            <p className="hint">{h.draftsHint}</p>
            <WorkTiles cards={drafts.slice(0, 12)} />
          </>
        ) : (
          <p className="hint">{h.noDrafts}</p>
        )}
      </section>

      <section className={page.section} aria-labelledby="sydamet">
        <div className={page.sectionHead}>
          <h2 id="sydamet">{h.newHearts}</h2>
          <Link href="/hallinta/sydamet">{h.allHearts}</Link>
        </div>
        {fresh.length ? (
          <ul className={styles.hearts}>
            {fresh.slice(0, 6).map((heart) => (
              <li key={heart.id}>
                <Icon name="heart" size={20} />
                <Link href="/hallinta/sydamet">{h.heartLine(heart.name, `”${heart.title}”`)}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">{h.noNewHearts}</p>
        )}
      </section>
    </>
  );
});
