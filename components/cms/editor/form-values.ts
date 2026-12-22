// The artwork form as the editor holds it (text as typed), and its conversion to what the server takes.
import type { ArtworkInput } from "@/lib/artworks/input";
import type { RoomSettings } from "@/lib/documents/content";
import type { Glazing, Support } from "@/lib/db/schema";
import { t } from "@/lib/labels";

export interface FormValues {
  title: string;
  year: string;
  widthCm: string;
  heightCm: string;
  support: Support;
  supportOther: string;
  media: string[];
  otherMedia: string;
  /** "" for no frame, else its kind: one of the known kinds, or her own words. */
  frame: string;
  frameWidthCm: string;
  glazing: Glazing;
  /** The mat's width; "0" (or empty) for none. Only with a frame. */
  matWidthCm: string;
  hangsBothWays: boolean;
  coloursAdded: string[];
  coloursRemoved: string[];
  colourNote: string;
  description: string;
  /** The work's colour in each colour version, as hex; "" is automatic. */
  wallColour: string;
  valoTint: string;
  bandColour: string;
  /** A room of its own; null uses the site's. */
  room: RoomSettings | null;
  given: boolean;
  givenTo: string;
}

export type FieldErrors = Partial<Record<keyof FormValues, string>>;

export const KNOWN_MEDIA = Object.keys(t.artwork.knownMedia);
export const FRAME_KINDS = Object.keys(t.artwork.frameKinds);
/** What a frame of each kind starts at, in cm. */
export const FRAME_WIDTHS: Record<string, string> = { puu: "3", musta: "2,5", valkoinen: "2,5" };
const text = (n: number | null) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export function valuesFromInput(input: ArtworkInput): FormValues {
  return {
    title: input.title,
    year: input.year ? String(input.year) : "",
    widthCm: text(input.widthCm),
    heightCm: text(input.heightCm),
    support: input.support,
    supportOther: input.supportOther ?? "",
    media: input.media.filter((m) => KNOWN_MEDIA.includes(m)),
    otherMedia: input.media.filter((m) => !KNOWN_MEDIA.includes(m)).join(", "),
    frame: input.frame ?? "",
    frameWidthCm: text(input.frameWidthCm),
    glazing: input.glazing,
    matWidthCm: input.mat && input.matWidthCm ? text(input.matWidthCm) : "0",
    hangsBothWays: input.hangsBothWays,
    coloursAdded: input.coloursAdded,
    coloursRemoved: input.coloursRemoved,
    colourNote: input.colourNote,
    description: input.description,
    wallColour: input.wallColour ?? "",
    valoTint: input.valoTint ?? "",
    bandColour: input.bandColour ?? "",
    room: input.room ?? null,
    given: input.given,
    givenTo: input.givenTo ?? ""
  };
}

/** What the save action takes: the server parses and checks it again (lib/artworks/input.ts). */
export function inputFromValues(values: FormValues) {
  const { otherMedia, ...rest } = values;
  const framed = Boolean(values.frame);
  const mat = framed && number(values.matWidthCm || "0") > 0;
  // Frame width, glass and mat only mean something with a frame.
  return {
    ...rest,
    media: [...values.media, ...otherMedia.split(",")],
    frame: values.frame || null,
    frameWidthCm: framed ? values.frameWidthCm : null,
    glazing: framed ? values.glazing : "ei",
    mat,
    matWidthCm: mat ? values.matWidthCm : null
  };
}

/** The frame's width when she picks a kind: its own default, unless she typed a width of her own. */
export function frameWidthFor(kind: string, values: FormValues) {
  const own = values.frameWidthCm.trim() && !Object.values(FRAME_WIDTHS).includes(values.frameWidthCm.trim());
  return own ? values.frameWidthCm : (FRAME_WIDTHS[kind] ?? values.frameWidthCm);
}

function number(value: string) {
  return Number(value.trim().replace(",", "."));
}

/** Problems she can fix, next to the field they are about. Empty when the form can be saved. */
export function checkValues(values: FormValues): FieldErrors {
  const s = t.studio.saving;
  const errors: FieldErrors = {};
  if (!values.title.trim()) errors.title = s.titleNeeded;
  if (values.year.trim() && !(Number.isInteger(number(values.year)) && number(values.year) >= 1000 && number(values.year) <= 3000)) {
    errors.year = s.yearNumber;
  }
  const measures: [keyof FormValues, string][] = [
    ["widthCm", "leveys"],
    ["heightCm", "korkeus"]
  ];
  for (const [key, what] of measures) {
    const value = String(values[key]).trim();
    if (value && !(number(value) > 0 && number(value) <= 2000)) errors[key] = s.number(what);
  }
  if (values.frame) {
    const e = t.studio.editor;
    const frame = values.frameWidthCm.trim();
    if (frame && Number.isNaN(number(frame))) errors.frameWidthCm = s.number("kehyksen leveys");
    else if (frame && !(number(frame) >= 0.5 && number(frame) <= 15)) errors.frameWidthCm = e.frameWidthRange;
    const mat = values.matWidthCm.trim();
    if (mat && Number.isNaN(number(mat))) errors.matWidthCm = s.number("paspartuun leveys");
    else if (mat && !(number(mat) >= 0 && number(mat) <= 20)) errors.matWidthCm = e.matRange;
  }
  return errors;
}

export const sameValues = (a: FormValues, b: FormValues) => JSON.stringify(a) === JSON.stringify(b);
