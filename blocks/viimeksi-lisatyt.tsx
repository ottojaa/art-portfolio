import Link from "next/link";
import { z } from "zod";
import { Hang } from "@/components/public/hang";
import { surfaceWalls } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { blockSection } from "@/lib/public/block-surface";
import { defineBlock } from "./define";

export const RECENT_SCALE = { desktop: 2.3, phone: 1.45 };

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
  Render: ({ props, site, place }) => {
    const works = site.newest.slice(0, props.count);
    return (
      <section className="b-recent" {...blockSection(place.key, props.title, props.walls, place.bandIndex)}>
        <div className="sec-head" data-reveal="" suppressHydrationWarning>
          <h2>{props.title}</h2>
          <Link className="more" href="/teokset">
            {t.site.seeAll} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="wall-row" tabIndex={0} role="group" aria-label={props.title}>
          {works.map((work, i) => (
            <Hang key={work.id} work={work} scale={RECENT_SCALE} index={i} />
          ))}
        </div>
        <p className="scale-note" data-reveal="" suppressHydrationWarning>
          <span className="bar" /> {t.site.scaleNote}
        </p>
      </section>
    );
  }
});
