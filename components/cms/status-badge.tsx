import type { ArtworkStatus } from "@/lib/db/schema";
import { t } from "@/lib/labels";
import { Icon, type IconName } from "./icons";
import styles from "./status-badge.module.css";

const icons: Record<ArtworkStatus, IconName> = { draft: "pencil", published: "eye", hidden: "eyeOff" };

/** A work's state in words and a shape, never by colour alone. */
export function StatusBadge({ status, pending = false, given = false }: { status: ArtworkStatus; pending?: boolean; given?: boolean }) {
  const s = t.studio.status;
  return (
    <span className={styles.row}>
      <span className={`${styles.badge} ${styles[status]}`}>
        <Icon name={icons[status]} size={16} />
        {s[status]}
      </span>
      {pending ? (
        <span className={`${styles.badge} ${styles.pending}`}>
          <Icon name="clock" size={16} />
          {s.pending}
        </span>
      ) : null}
      {given ? (
        <span className={`${styles.badge} ${styles.given}`}>
          <Icon name="gift" size={16} />
          {s.given}
        </span>
      ) : null}
    </span>
  );
}
