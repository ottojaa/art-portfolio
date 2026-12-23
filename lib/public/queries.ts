// Everything the public side reads. Each query names its columns: never given_to, never a heart's name, never
// anything of a draft, hidden or binned work. tests/public-privacy.test.ts holds this file to that.
import type { Db } from "@/lib/db";
import type { RenditionFile, LuminanceMap } from "@/lib/db/schema";
import { parseContent, HOME_SLUG, SETTINGS_SLUG } from "@/lib/documents/repo";
import { defaultSettings, roomSettings, type PageContent, type SiteSettings } from "@/lib/documents/content";
import { starterHome } from "@/lib/documents/starter";
import { effectiveColours } from "@/lib/photos/families";
import type { PublicArtwork, PublicArtworkCard, PublicPicture } from "./types";

function publishedArtworks(db: Db) {
  return db
    .selectFrom("artworks")
    .where("artworks.status", "=", "published")
    .where("artworks.deleted_at", "is", null);
}

interface RenditionColumns {
  rendition_id: string | null;
  r_width: number | null;
  r_height: number | null;
  files: RenditionFile[] | null;
  lqip: string | null;
  average_colour: string | null;
  palette: string[] | null;
  luminance: LuminanceMap | null;
}

function toPicture(row: RenditionColumns): PublicPicture | null {
  if (!row.rendition_id || !row.files) return null;
  return {
    renditionId: row.rendition_id,
    width: row.r_width!,
    height: row.r_height!,
    files: row.files,
    lqip: row.lqip!,
    averageColour: row.average_colour!,
    palette: row.palette!,
    luminance: row.luminance!
  };
}

/** Published works with their main picture, in her order (or newest first). Optionally only one colour. */
export async function publicArtworkCards(
  db: Db,
  options: { limit?: number; newestFirst?: boolean; colour?: string } = {}
): Promise<PublicArtworkCard[]> {
  let query = publishedArtworks(db)
    .leftJoin("artwork_photos", (join) =>
      join
        .onRef("artwork_photos.artwork_id", "=", "artworks.id")
        .on("artwork_photos.is_main", "=", true)
        .on("artwork_photos.deleted_at", "is", null)
    )
    .leftJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artworks.id",
      "artworks.slug",
      "artworks.title",
      "artworks.year",
      "artworks.width_cm",
      "artworks.height_cm",
      "artworks.given",
      "artworks.colours_added",
      "artworks.colours_removed",
      "artworks.frame",
      "artworks.frame_width_cm",
      "artworks.glazing",
      "artworks.mat",
      "artworks.mat_width_cm",
      "photo_renditions.id as rendition_id",
      "photo_renditions.width as r_width",
      "photo_renditions.height as r_height",
      "photo_renditions.files",
      "photo_renditions.lqip",
      "photo_renditions.average_colour",
      "photo_renditions.palette",
      "photo_renditions.colours",
      "photo_renditions.luminance"
    ]);
  query = options.newestFirst
    ? query.orderBy("artworks.published_at", "desc").orderBy("artworks.created_at", "desc")
    : query.orderBy("artworks.sort_order").orderBy("artworks.created_at");
  const rows = await query.execute();
  const cards = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    year: row.year,
    widthCm: row.width_cm,
    heightCm: row.height_cm,
    given: row.given,
    colours: effectiveColours(row.colours ?? [], row.colours_added, row.colours_removed),
    picture: toPicture(row),
    frame: row.frame,
    frameWidthCm: row.frame_width_cm,
    glazing: row.glazing,
    mat: row.mat,
    matWidthCm: row.mat_width_cm
  }));
  const filtered = options.colour ? cards.filter((card) => card.colours.includes(options.colour!)) : cards;
  return options.limit ? filtered.slice(0, options.limit) : filtered;
}

/** One work as the full-screen viewer needs it: its picture, its label line and its own colours. */
export interface ViewerEntry {
  slug: string;
  title: string;
  year: number | null;
  widthCm: number | null;
  heightCm: number | null;
  turnable: boolean;
  wallColour: string | null;
  valoTint: string | null;
  picture: Omit<PublicPicture, "luminance">;
}

/** Every published work with a picture, in her order, for stepping through in the viewer. */
export async function publicViewerEntries(db: Db): Promise<ViewerEntry[]> {
  const rows = await publishedArtworks(db)
    .innerJoin("artwork_photos", (join) =>
      join
        .onRef("artwork_photos.artwork_id", "=", "artworks.id")
        .on("artwork_photos.is_main", "=", true)
        .on("artwork_photos.deleted_at", "is", null)
    )
    .innerJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artworks.slug",
      "artworks.title",
      "artworks.year",
      "artworks.width_cm",
      "artworks.height_cm",
      "artworks.hangs_both_ways",
      "artworks.wall_colour",
      "artworks.valo_tint",
      "photo_renditions.id as rendition_id",
      "photo_renditions.width as r_width",
      "photo_renditions.height as r_height",
      "photo_renditions.files",
      "photo_renditions.lqip",
      "photo_renditions.average_colour",
      "photo_renditions.palette"
    ])
    .orderBy("artworks.sort_order")
    .orderBy("artworks.created_at")
    .execute();
  return rows.map((row) => ({
    slug: row.slug,
    title: row.title,
    year: row.year,
    widthCm: row.width_cm,
    heightCm: row.height_cm,
    turnable: row.hangs_both_ways,
    wallColour: row.wall_colour,
    valoTint: row.valo_tint,
    picture: {
      renditionId: row.rendition_id,
      width: row.r_width,
      height: row.r_height,
      files: row.files,
      lqip: row.lqip,
      averageColour: row.average_colour,
      palette: row.palette
    }
  }));
}

/** A published work by any address it has had. `canonicalSlug` differs when the address is an old one. */
export async function publicArtworkBySlug(
  db: Db,
  slug: string
): Promise<{ artwork: PublicArtwork; canonicalSlug: string } | undefined> {
  const row = await publishedArtworks(db)
    .innerJoin("artwork_slugs", "artwork_slugs.artwork_id", "artworks.id")
    .select([
      "artworks.id",
      "artworks.slug",
      "artworks.title",
      "artworks.year",
      "artworks.width_cm",
      "artworks.height_cm",
      "artworks.support",
      "artworks.support_other",
      "artworks.media",
      "artworks.frame",
      "artworks.frame_width_cm",
      "artworks.glazing",
      "artworks.mat",
      "artworks.mat_width_cm",
      "artworks.hangs_both_ways",
      "artworks.colours_added",
      "artworks.colours_removed",
      "artworks.colour_note",
      "artworks.description",
      "artworks.wall_colour",
      "artworks.valo_tint",
      "artworks.band_colour",
      "artworks.room",
      "artworks.given"
    ])
    .where("artwork_slugs.slug", "=", slug)
    .executeTakeFirst();
  if (!row) return undefined;

  const photos = await db
    .selectFrom("artwork_photos")
    .innerJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artwork_photos.is_main",
      "photo_renditions.id as rendition_id",
      "photo_renditions.width as r_width",
      "photo_renditions.height as r_height",
      "photo_renditions.files",
      "photo_renditions.lqip",
      "photo_renditions.average_colour",
      "photo_renditions.palette",
      "photo_renditions.colours",
      "photo_renditions.luminance"
    ])
    .where("artwork_photos.artwork_id", "=", row.id)
    .where("artwork_photos.deleted_at", "is", null)
    .orderBy("artwork_photos.is_main", "desc")
    .orderBy("artwork_photos.sort_order")
    .execute();
  const main = photos.find((photo) => photo.is_main);
  const pictures = photos.map(toPicture).filter((p): p is PublicPicture => p !== null);

  return {
    canonicalSlug: row.slug,
    artwork: {
      id: row.id,
      slug: row.slug,
      title: row.title,
      year: row.year,
      widthCm: row.width_cm,
      heightCm: row.height_cm,
      given: row.given,
      colours: effectiveColours(main?.colours ?? [], row.colours_added, row.colours_removed),
      picture: pictures[0] ?? null,
      pictures,
      support: row.support,
      supportOther: row.support_other,
      media: row.media,
      frame: row.frame,
      frameWidthCm: row.frame_width_cm,
      glazing: row.glazing,
      mat: row.mat,
      matWidthCm: row.mat_width_cm,
      hangsBothWays: row.hangs_both_ways,
      colourNote: row.colour_note,
      description: row.description,
      wallColour: row.wall_colour,
      valoTint: row.valo_tint,
      bandColour: row.band_colour,
      room: row.room ? roomSettings.parse(row.room) : null
    }
  };
}

async function publishedContent(db: Db, slug: string) {
  return db
    .selectFrom("documents")
    .innerJoin("document_versions", "document_versions.id", "documents.published_version_id")
    .select(["documents.kind", "document_versions.content"])
    .where("documents.slug", "=", slug)
    .where("documents.deleted_at", "is", null)
    .executeTakeFirst();
}

/** The published version of the home page or a text page. A page never published doesn't exist publicly. */
export async function publicPageContent(db: Db, slug: string): Promise<PageContent | undefined> {
  const row = await publishedContent(db, slug);
  if (!row || row.kind === "settings") return undefined;
  return parseContent(row.kind, row.content) as PageContent;
}

/** The home page: what she has published, even if that is an empty page; before her first Julkaise, the starter page. */
export const publicHomeContent = async (db: Db): Promise<PageContent> => (await publicPageContent(db, HOME_SLUG)) ?? starterHome();

/** The published site settings, or the defaults before the first Julkaise. */
export async function publicSettings(db: Db): Promise<SiteSettings> {
  const row = await publishedContent(db, SETTINGS_SLUG);
  return row ? parseContent("settings", row.content) : defaultSettings();
}

/** Published text pages she has put in the site's menu, in her order. */
export async function publicPageLinks(db: Db): Promise<{ slug: string; title: string }[]> {
  const rows = await db
    .selectFrom("documents")
    .innerJoin("document_versions", "document_versions.id", "documents.published_version_id")
    .select(["documents.slug", "document_versions.content"])
    .where("documents.kind", "=", "page")
    .where("documents.deleted_at", "is", null)
    .orderBy("documents.sort_order")
    .execute();
  return rows.flatMap((row) => {
    const content = parseContent("page", row.content) as PageContent;
    return content.inMenu ? [{ slug: row.slug, title: content.title || row.slug }] : [];
  });
}

/**
 * Whether one web picture may be served to anyone ("public"), only to a signed-in session ("private"), or not at
 * all. Only a file the rendition lists is ever named, so the address can't reach anything else on disk.
 */
export async function pictureAccess(
  db: Db,
  renditionId: string,
  file: string
): Promise<{ access: "public" | "private"; file: RenditionFile } | { access: "none" }> {
  const row = await db
    .selectFrom("photo_renditions")
    .innerJoin("artwork_photos", "artwork_photos.id", "photo_renditions.photo_id")
    .innerJoin("artworks", "artworks.id", "artwork_photos.artwork_id")
    .select(["artworks.status", "artworks.deleted_at", "artwork_photos.deleted_at as photo_deleted_at", "photo_renditions.files"])
    .where("photo_renditions.id", "=", renditionId)
    .executeTakeFirst();
  const entry = row?.files.find((f) => f.file === file);
  if (!row || !entry) return { access: "none" };
  const isPublic = row.status === "published" && !row.deleted_at && !row.photo_deleted_at;
  return { access: isPublic ? "public" : "private", file: entry };
}
