import Link from "next/link";
import type { CSSProperties } from "react";
import { z } from "zod";
import { Hang, type WallScale } from "@/components/public/hang";
import { surfaceWalls } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { outerSize } from "@/lib/public/artwork-facts";
import { blockSection } from "@/lib/public/block-surface";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { defineBlock, type BlockPlace } from "./define";

const SCALE: WallScale = { desktop: 2.3, phone: 1.45 };

/**
 * The scale the row hangs at. A full row runs past the edge of the screen at the usual scale; a few works on their own
 * would look lost there, so they hang larger, as far as they fit the wall side by side. Still one scale for them all.
 */
export function recentScale(works: PublicArtworkCard[]): WallScale {
  const sizes = works.map(outerSize);
  const across = sizes.reduce((sum, s) => sum + s.w, 0), widest = Math.max(...sizes.map((s) => s.w)), tallest = Math.max(...sizes.map((s) => s.h));
  const between = (min: number, max: number, ...fits: number[]) => Math.max(min, Math.floor(Math.min(max, ...fits) * 100) / 100);
  return {
    desktop: between(SCALE.desktop, 4.5, (1200 - 72 * (works.length - 1)) / across, 460 / tallest),
    // on a phone one work takes the width; of two or three, the next one shows at the edge
    phone: works.length > 3 ? SCALE.phone : between(SCALE.phone, 3, (works.length === 1 ? 350 : 250) / widest, 380 / tallest)
  };
}

/** The newest works, less those a hero above already shows. */
const recentWorks = ({ props, site, place }: { props: { count: number }; site: SiteData; place: BlockPlace }) =>
  site.newest.filter((work) => !place.inHero.has(work.id)).slice(0, props.count);

export const viimeksiLisatyt = defineBlock({
  type: "viimeksi-lisatyt",
  version: 1,
  label: t.blocks["viimeksi-lisatyt"].label,
  banded: true,
  schema: z.object({
    title: z.string().max(200).default(t.blocks["viimeksi-lisatyt"].defaultTitle),
    count: z.number().int().min(1).max(24).default(6),
    walls: surfaceWalls.default({ huoneet: "auto", valo: "auto", graafinen: "auto" })
  }),
  fields: [
    { name: "title", label: t.blocks["viimeksi-lisatyt"].title, kind: "text" },
    { name: "count", label: t.blocks["viimeksi-lisatyt"].count, kind: "number" }
  ],
  shows: recentWorks,
  Render: ({ props, site, place }) => {
    const works = recentWorks({ props, site, place });
    if (!works.length) return null;
    const scale = recentScale(works);
    // What the row's gaps shrink by, so that a row that nearly fits doesn't scroll.
    const row = { "--across": works.reduce((sum, work) => sum + outerSize(work).w, 0), "--gaps": Math.max(1, works.length - 1) };
    const { style, ...attributes } = blockSection(place.key, props.title, props.walls, place.bandIndex);
    return (
      <section className="b-recent" {...attributes} style={{ ...style, "--k-wide": scale.desktop, "--k-phone": scale.phone } as CSSProperties}>
        <div className="sec-head" data-reveal="" suppressHydrationWarning>
          <h2>{props.title}</h2>
          <Link className="more" href="/teokset">
            {t.site.seeAll} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="wall-row" style={row as CSSProperties} tabIndex={0} role="group" aria-label={props.title}>
          {works.map((work, i) => (
            <Hang key={work.id} work={work} scale={scale} index={i} />
          ))}
        </div>
        <p className="scale-note" data-reveal="" suppressHydrationWarning>
          <span className="bar" /> {t.site.scaleNote}
        </p>
      </section>
    );
  }
});
