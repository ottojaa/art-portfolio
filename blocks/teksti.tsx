import { z } from "zod";
import { surfaceWalls } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { blockSection } from "@/lib/public/block-surface";
import { defineBlock } from "./define";

export const paragraphs = (text: string) => text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

export const teksti = defineBlock({
  type: "teksti",
  version: 1,
  label: t.blocks.teksti.label,
  schema: z.object({
    title: z.string().max(200).default(""),
    body: z.string().max(20000).default(""),
    /** A line of hers, set apart under the text. */
    quote: z.string().max(1000).catch("").default(""),
    walls: surfaceWalls.default({ huoneet: "auto", valo: "auto", graafinen: "auto" })
  }),
  fields: [
    { name: "title", label: t.blocks.teksti.title, kind: "text" },
    { name: "body", label: t.blocks.teksti.body, kind: "textarea" },
    { name: "quote", label: t.blocks.teksti.quote, kind: "textarea" }
  ],
  Render: ({ props, place }) => (
    <section className="b-text" {...blockSection(place.key, props.title, props.walls, place.bandIndex)} data-reveal="" suppressHydrationWarning>
      {props.title ? <h2>{props.title}</h2> : null}
      {paragraphs(props.body).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
      {props.quote ? <blockquote>{props.quote}</blockquote> : null}
    </section>
  )
});
