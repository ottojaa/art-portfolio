// What the CMS shows of artworks: always as she left them, waiting edits included. Never used by the public side.
import type { Db } from "@/lib/db";
import type { ArtworkStatus, Corners, LightAdjust, LuminanceMap, PendingEdits, RenditionFile } from "@/lib/db/schema";
import { effectiveColours } from "@/lib/photos/families";
import type { ArtworkInput } from "./input";
import { effectiveInput } from "./pending";

export interface CmsPicture {
  renditionId: string;
  files: RenditionFile[];
  width: number;
  height: number;
  lqip: string;
}

export interface CmsArtworkCard {
  id: string;
  slug: string;
  title: string;
  year: number | null;
  widthCm: number | null;
  heightCm: number | null;
  media: string[];
  status: ArtworkStatus;
  hasPending: boolean;
  given: boolean;
  picture: CmsPicture | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface CmsPhoto {
  id: string;
  isMain: boolean;
  /** Only in what waits for Julkaise: a new photo, or a new crop, on a published work. */
  waiting: boolean;
  originalWidth: number;
  originalHeight: number;
  originalFilename: string;
  picture: CmsPicture | null;
  corners: Corners | null;
  sizeCm: { width: number; height: number } | null;
  adjust: LightAdjust | null;
  colours: string[];
  /** How much of the picture each colour family covers, 0–1 (families under 2 % left out). */
  colourShares: Record<string, number>;
  palette: string[];
  averageColour: string;
  luminance: LuminanceMap | null;
}

export interface CmsArtwork {
  id: string;
  slug: string;
  status: ArtworkStatus;
  revision: number;
  hasPending: boolean;
  publishedAt: Date | null;
  updatedAt: Date;
  deletedAt: Date | null;
  input: ArtworkInput;
  photos: CmsPhoto[];
  /** The colour families found in the main photo, before her corrections, and with them. */
  coloursFound: string[];
  colourShares: Record<string, number>;
  colours: string[];
}

const renditionColumns = [
  "photo_renditions.id as rendition_id",
  "photo_renditions.files",
  "photo_renditions.width as r_width",
  "photo_renditions.height as r_height",
  "photo_renditions.lqip"
] as const;

type PhotoPlan = PendingEdits["photos"];

/** The photos in the order she will see them, the main one marked, each with the picture it will have. */
function arrange<P extends { id: string; is_main: boolean; rendition_id: string | null }>(photos: P[], plan: PhotoPlan | null) {
  if (!plan) {
    return photos
      .filter((p) => p.rendition_id)
      .map((p) => ({ photo: p, isMain: p.is_main, renditionId: p.rendition_id!, waiting: false }));
  }
  return plan.order
    .map((id) => photos.find((p) => p.id === id))
    .filter((p): p is P => Boolean(p))
    .map((p) => {
      const renditionId = plan.renditions[p.id] ?? p.rendition_id;
      return { photo: p, isMain: p.id === plan.main, renditionId: renditionId!, waiting: Boolean(plan.renditions[p.id]) };
    })
    .filter((p) => p.renditionId);
}

async function renditionsById(db: Db, ids: string[]) {
  if (ids.length === 0) return new Map();
  const rows = await db
    .selectFrom("photo_renditions")
    .select([...renditionColumns, "corners", "size_cm", "adjust", "colours", "colour_shares", "palette", "average_colour", "luminance"])
    .where("id", "in", ids)
    .execute();
  return new Map(rows.map((row) => [row.rendition_id, row]));
}

const toPicture = (row: { rendition_id: string; files: RenditionFile[]; r_width: number; r_height: number; lqip: string }): CmsPicture => ({
  renditionId: row.rendition_id,
  files: row.files,
  width: row.r_width,
  height: row.r_height,
  lqip: row.lqip
});

/** Every work outside the bin (or in it), in her order, with its main picture as it will be. */
export async function cmsArtworkCards(db: Db, options: { inBin?: boolean } = {}): Promise<CmsArtworkCard[]> {
  const artworks = await db
    .selectFrom("artworks")
    .selectAll()
    .where("deleted_at", options.inBin ? "is not" : "is", null)
    .orderBy(options.inBin ? "deleted_at" : "sort_order", options.inBin ? "desc" : "asc")
    .execute();
  if (artworks.length === 0) return [];
  const photos = await db
    .selectFrom("artwork_photos")
    .select(["id", "artwork_id", "is_main", "rendition_id", "sort_order"])
    .where("artwork_id", "in", artworks.map((a) => a.id))
    .where("deleted_at", "is", null)
    .orderBy("sort_order")
    .execute();
  const mains = new Map<string, string>();
  for (const artwork of artworks) {
    const arranged = arrange(photos.filter((p) => p.artwork_id === artwork.id), artwork.pending?.photos ?? null);
    const main = arranged.find((p) => p.isMain) ?? arranged[0];
    if (main) mains.set(artwork.id, main.renditionId);
  }
  const renditions = await renditionsById(db, [...mains.values()]);
  return artworks.map((artwork) => {
    const input = effectiveInput(artwork);
    const rendition = renditions.get(mains.get(artwork.id));
    return {
      id: artwork.id,
      slug: artwork.slug,
      title: input.title,
      year: input.year,
      widthCm: input.widthCm,
      heightCm: input.heightCm,
      media: input.media,
      status: artwork.status,
      hasPending: artwork.pending !== null,
      given: input.given,
      picture: rendition ? toPicture(rendition) : null,
      createdAt: artwork.created_at,
      deletedAt: artwork.deleted_at
    };
  });
}

/** One work for the editor, as she left it. Undefined when there is no such work. */
export async function cmsArtwork(db: Db, id: string): Promise<CmsArtwork | undefined> {
  const artwork = await db.selectFrom("artworks").selectAll().where("id", "=", id).executeTakeFirst();
  if (!artwork) return undefined;
  const rows = await db
    .selectFrom("artwork_photos")
    .select(["id", "is_main", "rendition_id", "width", "height", "original_filename"])
    .where("artwork_id", "=", id)
    .where("deleted_at", "is", null)
    .orderBy("sort_order")
    .execute();
  const arranged = arrange(rows, artwork.pending?.photos ?? null);
  const renditions = await renditionsById(db, arranged.map((p) => p.renditionId));
  const photos: CmsPhoto[] = arranged.map(({ photo, isMain, renditionId, waiting }) => {
    const r = renditions.get(renditionId);
    return {
      id: photo.id,
      isMain,
      waiting,
      originalWidth: photo.width,
      originalHeight: photo.height,
      originalFilename: photo.original_filename,
      picture: r ? toPicture(r) : null,
      corners: r?.corners ?? null,
      sizeCm: r?.size_cm ?? null,
      adjust: r?.adjust ?? null,
      colours: r?.colours ?? [],
      colourShares: r?.colour_shares ?? {},
      palette: r?.palette ?? [],
      averageColour: r?.average_colour ?? "#8a8a8a",
      luminance: r?.luminance ?? null
    };
  });
  const input = effectiveInput(artwork);
  const main = photos.find((p) => p.isMain) ?? photos[0];
  const found = main?.colours ?? [];
  return {
    id: artwork.id,
    slug: artwork.slug,
    status: artwork.status,
    revision: artwork.revision,
    hasPending: artwork.pending !== null,
    publishedAt: artwork.published_at,
    updatedAt: artwork.updated_at,
    deletedAt: artwork.deleted_at,
    input,
    photos,
    coloursFound: found,
    colourShares: main?.colourShares ?? {},
    colours: effectiveColours(found, input.coloursAdded, input.coloursRemoved)
  };
}

export interface ArtworkSuggestions {
  media: string[];
  frames: string[];
  supports: string[];
  /** People she has given works to, and people who have hearted one: only ever shown in the CMS. */
  people: string[];
}

const distinct = (values: (string | null | undefined)[]) =>
  [...new Set(values.map((v) => v?.trim()).filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, "fi"));

/** Values she has used before, offered as she types. */
export async function artworkSuggestions(db: Db): Promise<ArtworkSuggestions> {
  const [artworks, hearts] = await Promise.all([
    db.selectFrom("artworks").select(["media", "frame", "support_other", "given_to", "pending"]).execute(),
    db.selectFrom("hearts").select("name").execute()
  ]);
  const inputs = artworks.map((a) => ({ ...a, fields: (a.pending?.fields ?? {}) as Partial<ArtworkInput> }));
  return {
    media: distinct(inputs.flatMap((a) => [...a.media, ...(a.fields.media ?? [])])),
    frames: distinct(inputs.flatMap((a) => [a.frame, a.fields.frame])),
    supports: distinct(inputs.flatMap((a) => [a.support_other, a.fields.supportOther])),
    people: distinct([...inputs.flatMap((a) => [a.given_to, a.fields.givenTo]), ...hearts.map((h) => h.name)])
  };
}

/** Photos in the bin, newest first, with the work they belong to. */
export async function cmsBinnedPhotos(db: Db) {
  const rows = await db
    .selectFrom("artwork_photos")
    .innerJoin("artworks", "artworks.id", "artwork_photos.artwork_id")
    .leftJoin("photo_renditions", "photo_renditions.id", "artwork_photos.rendition_id")
    .select([
      "artwork_photos.id",
      "artwork_photos.deleted_at",
      "artworks.id as artwork_id",
      "artworks.title",
      "artworks.pending",
      ...renditionColumns
    ])
    .where("artwork_photos.deleted_at", "is not", null)
    .orderBy("artwork_photos.deleted_at", "desc")
    .execute();
  return rows.map((row) => ({
    id: row.id,
    artworkId: row.artwork_id,
    artworkTitle: (row.pending?.fields as { title?: string } | undefined)?.title ?? row.title,
    deletedAt: row.deleted_at!,
    picture: row.rendition_id && row.files ? toPicture({ rendition_id: row.rendition_id, files: row.files, r_width: row.r_width!, r_height: row.r_height!, lqip: row.lqip! }) : null
  }));
}

/** The work by any address it has had, for the CMS's preview of its page. Undefined when there is none, or it is binned. */
export async function cmsArtworkBySlug(db: Db, slug: string): Promise<CmsArtwork | undefined> {
  const row = await db.selectFrom("artwork_slugs").select("artwork_id").where("slug", "=", slug).executeTakeFirst();
  const artwork = row ? await cmsArtwork(db, row.artwork_id) : undefined;
  return artwork && !artwork.deletedAt ? artwork : undefined;
}
