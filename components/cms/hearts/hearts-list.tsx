"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { markGivenAction } from "@/app/hallinta/_actions/artworks";
import { heartsViewedAction } from "@/app/hallinta/_actions/hearts";
import type { CmsArtworkCard } from "@/lib/artworks/cms-view";
import { t } from "@/lib/labels";
import { ArtworkPicture } from "../artwork-picture";
import { ConfirmDialog } from "../confirm-dialog";
import { Icon } from "../icons";
import { StatusBadge } from "../status-badge";
import styles from "./hearts-list.module.css";

export interface HeartGroup {
  artwork: CmsArtworkCard;
  givenTo: string | null;
  hearts: { id: string; name: string; when: string; isNew: boolean }[];
}

const h = t.studio.hearts;

/** Who wants what, by work, newest first; from here a work can be marked given to one of them. */
export function HeartsList({ groups }: { groups: HeartGroup[] }) {
  const router = useRouter();
  const [giving, setGiving] = useState<{ artwork: CmsArtworkCard; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  // What is new stays marked for this visit; next time only newer hearts are new.
  useEffect(() => {
    void heartsViewedAction();
  }, []);

  async function give() {
    if (!giving) return;
    setBusy(true);
    await markGivenAction(giving.artwork.id, giving.name);
    setBusy(false);
    setDone(h.givenDone(`”${giving.artwork.title}”`, giving.name));
    setGiving(null);
    router.refresh();
  }

  return (
    <>
      {done ? (
        <p role="status" className="ok">
          {done}
        </p>
      ) : null}
      <ul className={styles.groups}>
        {groups.map(({ artwork, givenTo, hearts }) => (
          <li key={artwork.id} className={styles.group}>
            <Link href={`/hallinta/teokset/${artwork.id}`} className={styles.work}>
              <span className={styles.mat}>
                {artwork.picture ? <ArtworkPicture picture={artwork.picture} sizes="140px" className={styles.picture} fit /> : <Icon name="image" />}
              </span>
              <span className={styles.workText}>
                <span className={styles.title}>{artwork.title}</span>
                <span className="hint">{h.count(hearts.length)}</span>
                <StatusBadge status={artwork.status} given={artwork.given} />
                {artwork.given && givenTo ? <span className={styles.givenTo}>{h.givenTo(givenTo)}</span> : null}
              </span>
            </Link>
            <ul className={styles.people}>
              {hearts.map((heart) => (
                <li key={heart.id} className={styles.person}>
                  <span className={styles.name}>
                    <Icon name="heart" size={18} />
                    <strong>{heart.name}</strong>
                    {heart.isNew ? <span className={styles.new}>{h.isNew}</span> : null}
                  </span>
                  <span className="hint">{h.when(heart.when)}</span>
                  {artwork.given && givenTo === heart.name ? (
                    <span className={styles.givenMark}>
                      <Icon name="gift" size={18} /> {t.artwork.given}
                    </span>
                  ) : (
                    <button type="button" className={styles.give} aria-label={h.giveTo(heart.name)} onClick={() => setGiving({ artwork, name: heart.name })}>
                      <Icon name="gift" size={18} />
                      {h.give}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={giving !== null}
        title={giving ? h.giveTitle(`”${giving.artwork.title}”`, giving.name) : ""}
        confirm={h.giveConfirm}
        cancel={t.studio.remove.cancel}
        busy={busy}
        onCancel={() => setGiving(null)}
        onConfirm={give}
      >
        <p>{h.giveBody}</p>
      </ConfirmDialog>
    </>
  );
}
