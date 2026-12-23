// The label on an artwork's page: rows she left empty are not shown.
import { expect, it } from "vitest";
import { t } from "@/lib/labels";
import { labelRows } from "@/lib/public/artwork-facts";
import type { PublicArtwork } from "@/lib/public/types";

const work = { widthCm: 50, heightCm: 70, support: "paperi", media: [] as string[], frame: null, colours: [] as string[] } as unknown as PublicArtwork;
const keys = (w: PublicArtwork) => labelRows(w).map((row) => row.key);

it("shows the technique only when she has given one", () => {
  expect(keys(work)).not.toContain(t.artwork.media);
  expect(keys({ ...work, media: ["akryyli"] })).toContain(t.artwork.media);
});
