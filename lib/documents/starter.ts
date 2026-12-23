// The home page a new site starts with: ready-made from the ordinary sections, so that publishing a painting is enough
// to make the page come alive. It holds no words about the artist or the art: the hero's heading is left empty, which
// draws the artist's name (or the site's), and every other text is a section's own heading.
// Plain data, checked against the blocks' schemas by tests: this module is also loaded at server start, without them.
import type { PageContent } from "./content";

const quiet = { eyebrow: "", title: "", text: "" };

export const starterHome = (): PageContent => ({
  title: "",
  inMenu: true,
  blocks: [
    {
      id: "aloitus-hero",
      type: "hero",
      v: 1,
      // The text on the right gives the painting the wide side of the wall, and the light.
      // Every style starts as quiet as the first, so trying another never puts words in her mouth.
      props: { style: "seina", seina: { ...quiet, align: "right" }, lahikuva: quiet, ripustus: quiet, varikentta: quiet, vuorottelu: quiet, panoraama: quiet }
    },
    { id: "aloitus-viimeksi", type: "viimeksi-lisatyt", v: 1, props: {} },
    { id: "aloitus-kaikki", type: "kaikki-teokset", v: 1, props: { text: "" } }
  ]
});
