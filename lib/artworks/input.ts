import { z } from "zod";
import { roomSettings } from "@/lib/documents/content";
import { COLOUR_FAMILIES } from "@/lib/photos/families";

const optionalNumber = (max: number) =>
  z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : Number(String(value).replace(",", "."))),
    z.number().positive().max(max).nullable()
  );
const optionalText = (max: number) =>
  z.preprocess((value) => (typeof value === "string" && value.trim() ? value.trim() : null), z.string().max(max).nullable());
const list = z.preprocess(
  (value) => (Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : []),
  z.array(z.string()).transform((items) => [...new Set(items.map((item) => item.trim().toLowerCase()).filter(Boolean))])
);

/** Text from a textarea: browsers send its line breaks as CRLF. */
const multiline = (max: number) =>
  z.preprocess((value) => (typeof value === "string" ? value.replace(/\r\n?/g, "\n") : value), z.string().trim().max(max).default(""));

export const hexColour = z.string().regex(/^#[0-9a-f]{6}$/i);

/** What the CMS form sends for an artwork. Everything but the title is optional while it is a draft. */
export const artworkInput = z.object({
  title: z.string().trim().min(1).max(200),
  year: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1000).max(3000).nullable()),
  widthCm: optionalNumber(2000),
  heightCm: optionalNumber(2000),
  support: z.enum(["kangas", "paperi", "muu"]).default("kangas"),
  supportOther: optionalText(100),
  media: list,
  frame: optionalText(100),
  frameWidthCm: optionalNumber(100),
  glazing: z.enum(["ei", "lasi", "akryyli"]).default("ei"),
  mat: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
  matWidthCm: optionalNumber(100),
  hangsBothWays: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
  coloursAdded: list,
  coloursRemoved: list,
  colourNote: multiline(2000),
  description: multiline(20000),
  /** Her colour for the work's page in each colour version (Huoneet's wall, Valo's tint, Graafinen's band); null is automatic. */
  wallColour: z.preprocess((v) => (v ? v : null), hexColour.nullable()),
  valoTint: z.preprocess((v) => (v ? v : null), hexColour.nullable()),
  bandColour: z.preprocess((v) => (v ? v : null), hexColour.nullable()),
  /** A room of its own for this work; null uses the site's. */
  room: z.preprocess((v) => (v && typeof v === "object" ? v : null), roomSettings.nullable()),
  given: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
  givenTo: optionalText(200)
});
export type ArtworkInput = z.infer<typeof artworkInput>;

/** Reads the artwork form: checkboxes by presence, media from checkboxes plus a free comma-separated list. */
export function artworkFormValues(form: FormData) {
  const values: Record<string, unknown> = {};
  for (const key of Object.keys(artworkInput.shape)) values[key] = form.get(key) ?? undefined;
  values.media = [...form.getAll("media").map(String), ...String(form.get("otherMedia") ?? "").split(",")];
  // Each colour family is "auto" (as found in the photo), "on" or "off": her corrections, kept apart.
  values.coloursAdded = COLOUR_FAMILIES.filter((family) => form.get(`colour:${family}`) === "on");
  values.coloursRemoved = COLOUR_FAMILIES.filter((family) => form.get(`colour:${family}`) === "off");
  return values;
}
