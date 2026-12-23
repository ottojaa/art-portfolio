import { z } from "zod";
import { heroWorks, HeroView } from "@/components/public/heroes";
import { WALL_KEYS } from "@/lib/documents/content";
import { PANORAMA_EXTRA, PANORAMA_HEIGHTS } from "@/lib/heroes/readability";
import { t } from "@/lib/labels";
import { workIds } from "@/lib/public/pick-works";
import { defineBlock } from "./define";

const d = t.blocks.hero.defaults;
export const HERO_STYLES = ["seina", "lahikuva", "ripustus", "varikentta", "vuorottelu", "panoraama"] as const;
export type HeroStyle = (typeof HERO_STYLES)[number];

const text = (eyebrow: string, title: string, body: string) => ({
  /** The small line above the heading. */
  eyebrow: z.string().max(200).catch(eyebrow),
  title: z.string().max(200).catch(title),
  text: z.string().max(2000).catch(body)
});
const wall = (fallback: "auto" | (typeof WALL_KEYS)[number]) => z.enum(["auto", ...WALL_KEYS]).catch(fallback);
const point = (x: number, y: number) =>
  z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).catch({ x, y });
const slider = (min: number, max: number, fallback: number) => z.number().min(min).max(max).catch(fallback);
const choice = <T extends readonly [number, ...number[]]>(values: T, fallback: T[number]) =>
  z.number().refine((v) => values.includes(v)).catch(fallback);
const style = <S extends z.ZodRawShape>(shape: S) => z.object(shape).prefault({} as never);

/**
 * The home page's opening: one of six styles, each with its own settings. Every style keeps its settings, so she
 * can switch between them and back without losing anything. Works are chosen by id; none chosen means the newest.
 */
export const heroSchema = z.object({
  style: z.enum(HERO_STYLES).catch("seina"),
  seina: style({
    works: workIds(1),
    ...text(d.eyebrow, d.title, d.seinaText),
    wall: wall("auto"),
    /**
     * Which side of the painting the text is on, on a computer. Pages saved before this carry `align`, whose both
     * values drew the text on the right; it is not read any more, so those pages keep their text there.
     */
    textSide: z.enum(["right", "left"]).catch("right"),
    /** The light comes up on the painting. */
    light: z.boolean().catch(true)
  }),
  lahikuva: style({
    works: workIds(1),
    ...text(d.lahikuvaEyebrow, d.lahikuvaTitle, d.lahikuvaText),
    /** The point in the picture it starts from, in %. */
    focus: point(30, 72),
    duration: choice([5, 7, 9, 12] as const, 7),
    wall: wall("kalkki")
  }),
  ripustus: style({
    works: workIds(5),
    ...text(d.ripustusEyebrow, d.ripustusTitle, d.ripustusText),
    wall: wall("terra")
  }),
  varikentta: style({
    works: workIds(1),
    ...text(d.eyebrow, d.title, d.varikenttaText),
    /** `auto`: the painting's first palette colour; or another of its colours. */
    colour: z.union([z.literal("auto"), z.string().regex(/^#[0-9a-f]{6}$/i)]).catch("auto"),
    side: z.enum(["right", "left"]).catch("right")
  }),
  vuorottelu: style({
    works: workIds(6),
    ...text(d.eyebrow, d.title, d.vuorotteluText),
    interval: choice([4, 6, 8, 10] as const, 6)
  }),
  panoraama: style({
    works: workIds(1),
    ...text(d.eyebrow, d.title, d.panoraamaText),
    /** The point that stays in view on every screen shape, in %. */
    focus: point(50, 45),
    zoom: slider(1, 3, 1.6),
    blur: slider(0, 24, 3),
    contrast: slider(40, 160, 100),
    opacity: slider(0, 100, 85),
    bg: z.enum(["auto", ...WALL_KEYS, ...(Object.keys(PANORAMA_EXTRA) as (keyof typeof PANORAMA_EXTRA)[])]).catch("auto"),
    ink: z.enum(["auto", "light", "dark"]).catch("auto"),
    height: z.enum(Object.keys(PANORAMA_HEIGHTS) as [keyof typeof PANORAMA_HEIGHTS, ...(keyof typeof PANORAMA_HEIGHTS)[]]).catch("keski")
  })
});
export type HeroProps = z.output<typeof heroSchema>;

export const hero = defineBlock({
  type: "hero",
  version: 1,
  label: t.blocks.hero.label,
  schema: heroSchema,
  fields: [],
  // Panoraama is a blurred detail behind the text: the work itself hasn't been seen yet.
  shows: ({ props, site }) => (props.style === "panoraama" ? [] : heroWorks(props, site)),
  // Called, not rendered: a hero without a work must count as not drawn, so the page knows what comes first.
  Render: ({ props, site, place }) => HeroView({ hero: props, site, first: place.first })
});
