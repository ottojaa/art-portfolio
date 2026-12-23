import { z } from "zod";
import { Hang } from "@/components/public/hang";
import { surfaceWalls } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { blockSection } from "@/lib/public/block-surface";
import { pickWorks, workIds } from "@/lib/public/pick-works";
import type { SiteData } from "@/lib/public/types";
import { defineBlock } from "./define";

const SCALE = { desktop: 3.6, phone: 1.7 };

const highlighted = ({ props, site }: { props: { works: string[] }; site: SiteData }) => pickWorks(site, props.works, props.works.length ? 1 : 4);

/** A highlight: a few works she puts together, with a heading and a few words, in a room of their own. */
export const kokonaisuus = defineBlock({
  type: "kokonaisuus",
  version: 1,
  label: t.blocks.kokonaisuus.label,
  banded: true,
  schema: z.object({
    title: z.string().max(200).default(t.blocks.kokonaisuus.defaultTitle),
    intro: z.string().max(2000).default(""),
    works: workIds(24).default([]),
    walls: surfaceWalls.default({ huoneet: "auto", valo: "auto", graafinen: "auto" })
  }),
  fields: [
    { name: "title", label: t.blocks.kokonaisuus.title, kind: "text" },
    { name: "intro", label: t.blocks.kokonaisuus.intro, kind: "textarea" }
  ],
  shows: highlighted,
  Render: ({ props, site, place }) => {
    const works = highlighted({ props, site });
    if (!works.length) return null;
    return (
      <section className="b-highlight" {...blockSection(place.key, props.title, props.walls, place.bandIndex)}>
        <div className="room-head" data-reveal="" suppressHydrationWarning>
          <p className="eyebrow">{t.site.highlightEyebrow(works.length)}</p>
          <h2>{props.title}</h2>
          {props.intro ? <p>{props.intro}</p> : null}
        </div>
        <div className="room">
          {works.map((work, i) => (
            <Hang key={work.id} work={work} scale={SCALE} index={i} />
          ))}
        </div>
      </section>
    );
  }
});
