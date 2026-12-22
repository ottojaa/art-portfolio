import { z } from "zod";
import { ArtworkCard } from "@/components/artwork-card";
import { t } from "@/lib/labels";
import { defineBlock } from "./define";

export const viimeksiLisatyt = defineBlock({
  type: "viimeksi-lisatyt",
  version: 1,
  label: t.blocks["viimeksi-lisatyt"].label,
  schema: z.object({
    title: z.string().max(200).default(t.blocks["viimeksi-lisatyt"].defaultTitle),
    count: z.number().int().min(1).max(24).default(6)
  }),
  fields: [
    { name: "title", label: t.blocks["viimeksi-lisatyt"].title, kind: "text" },
    { name: "count", label: t.blocks["viimeksi-lisatyt"].count, kind: "number" }
  ],
  Render: async ({ props, context }) => {
    const works = await context.recentArtworks(props.count);
    return (
      <section>
        {props.title ? <h2>{props.title}</h2> : null}
        <ul>
          {works.map((work) => (
            <li key={work.id}>
              <ArtworkCard work={work} />
            </li>
          ))}
        </ul>
      </section>
    );
  }
});
