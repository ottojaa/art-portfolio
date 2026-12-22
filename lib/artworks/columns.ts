// Writing an artwork's form into its columns: shared by direct saves and by Julkaise (pending.ts).
import { sql } from "kysely";
import type { Db } from "@/lib/db";
import type { ArtworkInput } from "./input";
import { slugify, uniqueSlug } from "./slug";

export class NeedsSizeError extends Error {
  constructor() {
    super("a published artwork needs its size");
  }
}

export function columns(input: ArtworkInput) {
  return {
    title: input.title,
    year: input.year,
    width_cm: input.widthCm,
    height_cm: input.heightCm,
    support: input.support,
    support_other: input.support === "muu" ? input.supportOther : null,
    media: input.media,
    frame: input.frame,
    frame_width_cm: input.frame ? input.frameWidthCm : null,
    glazing: input.glazing,
    mat: input.mat,
    mat_width_cm: input.mat ? input.matWidthCm : null,
    hangs_both_ways: input.hangsBothWays,
    colours_added: input.coloursAdded,
    colours_removed: input.coloursRemoved,
    colour_note: input.colourNote,
    description: input.description,
    wall_colour: input.wallColour,
    valo_tint: input.valoTint,
    band_colour: input.bandColour,
    room: input.room ? JSON.stringify(input.room) : null,
    given: input.given,
    given_to: input.given ? input.givenTo : null
  };
}

export async function freeSlug(db: Db, title: string, artworkId?: string) {
  const base = slugify(title);
  return uniqueSlug(base, async (slug) => {
    const owner = await db.selectFrom("artwork_slugs").select("artwork_id").where("slug", "=", slug).executeTakeFirst();
    return Boolean(owner && owner.artwork_id !== artworkId);
  });
}

/**
 * Writes the form into the columns, giving the work a new address when its title changes (old ones keep working).
 * The caller holds the row's lock and has checked its revision. Returns the new revision.
 */
export async function writeArtworkColumns(
  trx: Db,
  current: { id: string; title: string; slug: string },
  input: ArtworkInput
): Promise<number> {
  let slug = current.slug;
  if (input.title !== current.title && slugify(input.title) !== slugify(current.title)) {
    slug = await freeSlug(trx, input.title, current.id);
    await trx.insertInto("artwork_slugs").values({ slug, artwork_id: current.id }).onConflict((oc) => oc.doNothing()).execute();
  }
  const row = await trx
    .updateTable("artworks")
    .set({ ...columns(input), slug, revision: sql<number>`revision + 1`, updated_at: new Date() })
    .where("id", "=", current.id)
    .returning("revision")
    .executeTakeFirstOrThrow();
  return row.revision;
}
