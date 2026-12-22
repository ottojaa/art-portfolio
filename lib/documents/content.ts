import { z } from "zod";

/** A block as stored in a page. Its props are checked against its type's schema only when it is used. */
export const storedBlock = z.object({
  id: z.string().min(1).max(64),
  type: z.string().min(1).max(64),
  v: z.number().int().min(1),
  props: z.unknown()
});
export type StoredBlock = z.infer<typeof storedBlock>;

export const pageContent = z.object({
  title: z.string().max(200).catch(""),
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

export const ROOM_PROPS = ["tv", "sohva", "nojatuoli", "poyta", "kasvi", "lamppu"] as const;
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

/**
 * The site settings, versioned like a block. Every field falls back to its default on its own, so a stored value
 * that no longer fits loses only that field.
 */
export const SETTINGS_VERSION = 1;
export const siteSettings = z.object({
  siteName: z.string().trim().min(1).max(100).catch("Elämän värit"),
  artist: z.string().trim().max(100).catch("Taiteilijan nimi"),
  colourVersion: z.enum(["huoneet", "valo", "graafinen"]).catch("huoneet"),
  stripe: z.boolean().catch(false),
  room: z
    .object({
      wallColour: hex.catch("#e9e4da"),
      props: z.array(z.enum(ROOM_PROPS)).catch([])
    })
    .catch({ wallColour: "#e9e4da", props: [] }),
  searchVisible: z.boolean().catch(false)
});
export type SiteSettings = z.infer<typeof siteSettings>;

export const defaultSettings = (): SiteSettings => siteSettings.parse({});
export const emptyPage = (title = ""): PageContent => ({ title, blocks: [] });
