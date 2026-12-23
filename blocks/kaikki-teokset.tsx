import Link from "next/link";
import type { CSSProperties } from "react";
import { z } from "zod";
import { Picture } from "@/components/public/picture";
import { t } from "@/lib/labels";
import { paintingSize } from "@/lib/public/artwork-facts";
import { defineBlock } from "./define";

const STRIP = 9;
/** With fewer works than this, a strip of works the page has just shown is only repetition. */
const WORTH_REPEATING = 4;

/** A strip of the newest works at their relative sizes, leading to all works. */
export const kaikkiTeokset = defineBlock({
  type: "kaikki-teokset",
  version: 1,
  label: t.blocks["kaikki-teokset"].label,
  schema: z.object({
    title: z.string().max(200).default(t.blocks["kaikki-teokset"].defaultTitle),
    text: z.string().max(500).default(t.blocks["kaikki-teokset"].defaultText)
  }),
  fields: [
    { name: "title", label: t.blocks["kaikki-teokset"].title, kind: "text" },
    { name: "text", label: t.blocks["kaikki-teokset"].text, kind: "text" }
  ],
  shows: ({ site }) => site.newest.slice(0, STRIP),
  Render: ({ props, site, place }) => (!site.works.length || (site.works.length < WORTH_REPEATING && site.works.every((work) => place.above.has(work.id)))) ? null : (
    <section className="b-all" data-reveal="" suppressHydrationWarning>
      <Link href="/teokset" className="all-link">
        <span className="all-strip" aria-hidden="true">
          {site.newest.slice(0, STRIP).map((work) => {
            const size = paintingSize(work);
            return (
              <span key={work.id} style={{ "--wcm": size.w, "--hcm": size.h } as CSSProperties}>
                {work.picture ? <Picture picture={work.picture} alt="" sizes={`(max-width: 760px) ${Math.round(size.w * 0.3)}px, ${Math.round(size.w * 0.7)}px`} /> : null}
              </span>
            );
          })}
        </span>
        <span className="all-title">
          {props.title} <span aria-hidden="true">→</span>
        </span>
        <span className="all-sub">
          {props.text} {t.site.worksCount(site.works.length)}.
        </span>
      </Link>
    </section>
  )
});
