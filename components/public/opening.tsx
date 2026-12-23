// The site before its first painting: an empty wall, the light coming up on it, a name and one quiet line. The home
// page and the all-works page both open like this. Its styles and motion are the heroes' (Reduce Motion included).
import type { CSSProperties } from "react";
import { BANDS, WALLS } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import type { SiteData } from "@/lib/public/types";
import { tone, wallHex } from "@/lib/site/colour";

const OPENING_WALLS = { huoneet: WALLS.meri, valo: WALLS.kalkki, graafinen: "#f3f1ec" } as const;

export function Opening({ title, site }: { title: string; site: SiteData }) {
  const { colourVersion, allWorksWalls } = site.settings;
  const wall = wallHex(colourVersion === "huoneet" ? allWorksWalls.huoneet : null, OPENING_WALLS[colourVersion]);
  return (
    <section className={`hero hero-opening tone-${tone(wall)}`} data-block="hero" style={{ "--wall": wall } as CSSProperties}>
      <div className="op-light" aria-hidden="true" />
      <div className="op-text">
        <h1>{title}</h1>
        {colourVersion === "graafinen" ? (
          <div className="op-bands" aria-hidden="true">
            {Object.values(BANDS).map((band, i) => (
              <span key={band} style={{ "--c": band, "--i": i } as CSSProperties} />
            ))}
          </div>
        ) : null}
        <p className="lead">{t.site.beingHung}</p>
      </div>
    </section>
  );
}
