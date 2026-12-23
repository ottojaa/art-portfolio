import { z } from "zod";

/** A block as stored in a page. Its props are checked against its type's schema only when it is used. */
export const storedBlock = z.object({
  id: z.string().min(1).max(64),
  type: z.string().min(1).max(64),
  v: z.number().int().min(1),
  props: z.unknown(),
  /** Kept on the page but not shown, until she shows it again. */
  hidden: z.boolean().optional()
});
export type StoredBlock = z.infer<typeof storedBlock>;

export const pageContent = z.object({
  title: z.string().max(200).catch(""),
  /** Whether a text page is in the site's menu. Pages stored before this existed are. */
  inMenu: z.boolean().catch(true),
  // One bad entry drops only itself, never the page.
  blocks: z
    .array(z.unknown())
    .catch([])
    .transform((items) => items.flatMap((item) => {
      const parsed = storedBlock.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }))
});
export type PageContent = z.infer<typeof pageContent>;

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

/** Her six walls: the painted rooms of Huoneet, the tints of Valo, the hero walls. Values are the paint colours. */
export const WALLS = {
  kalkki: "#ece6dc",
  savi: "#d8c9b1",
  salvia: "#b7bfae",
  meri: "#2f4a4f",
  yo: "#1f2838",
  terra: "#8d4a3b"
} as const;
export type WallKey = keyof typeof WALLS;
export const WALL_KEYS = Object.keys(WALLS) as WallKey[];

/** Graafinen's band colours. */
export const BANDS = {
  terra: "#c4562f",
  navy: "#1f2a44",
  lime: "#c9cf5c",
  sky: "#8ec3dc",
  maroon: "#6e1f2e"
} as const;
export type BandKey = keyof typeof BANDS;
export const BAND_KEYS = Object.keys(BANDS) as BandKey[];

/** Ordinary home wall colours for the room, beside her six walls. */
export const HOME_WALLS = {
  valkoinen: "#f2f0eb",
  murrettu: "#e8e2d6",
  vaaleanharmaa: "#d5d3ce",
  greige: "#cbc2b3",
  tummanharmaa: "#4b4c4e"
} as const;
export type HomeWallKey = keyof typeof HOME_WALLS;

export const ROOM_SETS = ["olohuone", "tv", "lukunurkka", "tyhja"] as const;
export const ROOM_PROPS = ["sohva", "nojatuoli", "tv", "lamppu", "kasvi", "poyta"] as const;
export type RoomProp = (typeof ROOM_PROPS)[number];
/** The props each room set has when she hasn't picked her own. */
export const ROOM_SET_PROPS: Record<(typeof ROOM_SETS)[number], RoomProp[]> = {
  olohuone: ["sohva", "poyta", "kasvi"],
  tv: ["tv", "kasvi"],
  lukunurkka: ["nojatuoli", "lamppu", "poyta"],
  tyhja: []
};

const roomWall = z.union([z.enum(["sivu", ...WALL_KEYS, ...(Object.keys(HOME_WALLS) as HomeWallKey[])]), hex]);
/**
 * The room on an artwork page: a set, its props (null: the set's own), and the wall (`sivu`: the page's own wall,
 * her walls, the home colours, or any colour). The site has one; a work may have its own.
 */
export const roomSettings = z
  .object({
    set: z.enum(ROOM_SETS).catch("olohuone"),
    props: z.array(z.enum(ROOM_PROPS)).nullable().catch(null),
    wall: roomWall.catch("sivu")
  })
  .catch({ set: "olohuone", props: null, wall: "sivu" });
export type RoomSettings = z.infer<typeof roomSettings>;

/**
 * The colour of a block, a page or a work, one choice per colour version (each keeps its own, so switching version
 * loses nothing). `auto` everywhere by default: Huoneet uses the block's default wall, Valo the work in view,
 * Graafinen the five bands in turn.
 */
export const surfaceWalls = z
  .object({
    huoneet: z.enum(["auto", ...WALL_KEYS]).catch("auto"),
    valo: z.enum(["auto", ...WALL_KEYS]).catch("auto"),
    graafinen: z.enum(["auto", ...BAND_KEYS]).catch("auto")
  })
  .catch({ huoneet: "auto", valo: "auto", graafinen: "auto" });
export type SurfaceWalls = z.infer<typeof surfaceWalls>;
export const autoWalls = (): SurfaceWalls => ({ huoneet: "auto", valo: "auto", graafinen: "auto" });

export const COLOUR_VERSIONS = ["huoneet", "valo", "graafinen"] as const;
export type ColourVersion = (typeof COLOUR_VERSIONS)[number];

/**
 * The site settings, versioned like a block. Every field falls back to its default on its own, so a stored value
 * that no longer fits loses only that field.
 */
export const SETTINGS_VERSION = 1;
/** The names a new site has until she gives it her own. */
export const PLACEHOLDER_NAMES = { siteName: "Elämän värit", artist: "Taiteilijan nimi" };
export const siteSettings = z.object({
  siteName: z.string().trim().min(1).max(100).catch(PLACEHOLDER_NAMES.siteName),
  artist: z.string().trim().max(100).catch(PLACEHOLDER_NAMES.artist),
  colourVersion: z.enum(COLOUR_VERSIONS).catch("huoneet"),
  /** The painting's own colours as a stripe on its page and in the viewer. */
  stripe: z.boolean().catch(true),
  /** The colour swatches on all works. */
  colourFilter: z.boolean().catch(true),
  room: roomSettings,
  /** The all-works page's own colour in each version. */
  allWorksWalls: surfaceWalls,
  searchVisible: z.boolean().catch(false)
});
export type SiteSettings = z.infer<typeof siteSettings>;

/** The artist's name, or null while it is still the placeholder (or empty): visitors never see "Taiteilijan nimi". */
export const artistName = (settings: Pick<SiteSettings, "artist">): string | null =>
  settings.artist && settings.artist !== PLACEHOLDER_NAMES.artist ? settings.artist : null;
/** The name a page can open with: the artist's, or the site's until there is one. */
export const openingName = (settings: Pick<SiteSettings, "artist" | "siteName">): string => artistName(settings) ?? settings.siteName;
/** Whether she has given the site either name. */
export const isNamed = (settings: SiteSettings | null): boolean => Boolean(settings && (settings.siteName !== PLACEHOLDER_NAMES.siteName || artistName(settings)));

export const defaultSettings = (): SiteSettings => siteSettings.parse({});
export const emptyPage = (title = ""): PageContent => ({ title, inMenu: true, blocks: [] });
