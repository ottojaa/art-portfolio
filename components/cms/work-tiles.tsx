import Link from "next/link";
import type { CmsArtworkCard } from "@/lib/artworks/cms-view";
import { t } from "@/lib/labels";
import { ArtworkPicture } from "./artwork-picture";
import { Icon } from "./icons";
import { StatusBadge } from "./status-badge";
import styles from "./work-tiles.module.css";

/** A row of works as small pictures with their titles, each opening its editor. */
export function WorkTiles({ cards }: { cards: CmsArtworkCard[] }) {
  return (
    <ul className={styles.tiles}>
      {cards.map((card) => (
        <li key={card.id}>
          <Link href={`/hallinta/teokset/${card.id}`} className={styles.tile}>
            <span className={styles.mat}>
              {card.picture ? (
                <ArtworkPicture picture={card.picture} sizes="180px" className={styles.picture} fit />
              ) : (
                <Icon name="image" size={28} />
              )}
            </span>
            <span className={styles.title}>{card.title}</span>
            <StatusBadge status={card.status} pending={card.hasPending} />
          </Link>
        </li>
      ))}
      {cards.length === 0 ? null : <li className="visually-hidden">{t.studio.list.count(cards.length)}</li>}
    </ul>
  );
}
