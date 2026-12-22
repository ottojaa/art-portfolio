import { z } from "zod";
import { t } from "@/lib/labels";
import { defineBlock } from "./define";

export const teksti = defineBlock({
  type: "teksti",
  version: 1,
  label: t.blocks.teksti.label,
  schema: z.object({
    title: z.string().max(200).default(""),
    body: z.string().max(20000).default("")
  }),
  fields: [
    { name: "title", label: t.blocks.teksti.title, kind: "text" },
    { name: "body", label: t.blocks.teksti.body, kind: "textarea" }
  ],
  Render: ({ props }) => (
    <section>
      {props.title ? <h2>{props.title}</h2> : null}
      {props.body
        .split(/\n{2,}/)
        .filter((paragraph) => paragraph.trim())
        .map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
    </section>
  )
});
