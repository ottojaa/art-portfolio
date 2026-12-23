"use client";

// Each kind of section's settings, from its block's own schema (blocks/*.tsx): the editor and the site read the same
// fields with the same defaults. Every change goes through `change`, which makes it an undoable step.
import { HERO_STYLES, heroSchema, type HeroProps, type HeroStyle } from "@/blocks/hero";
import type { ColourVersion, SurfaceWalls } from "@/lib/documents/content";
import { autoWalls, openingName } from "@/lib/documents/content";
import { estimatedView, readability, readNote, type PanoramaHeight, type PanoramaSettings } from "@/lib/heroes/readability";
import { t, te } from "@/lib/labels";
import { pickWorks } from "@/lib/public/pick-works";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { accentOf, wallFor } from "@/lib/site/colour";
import { Choice, TextField } from "../editor/fields";
import { Group, PointPicker, Slider, Swatches, Switch } from "./controls";
import { HERO_THUMBS } from "./thumbs";
import { autoSwatch, herWalls, panoramaBackgrounds, SurfaceWallsControl } from "./walls";
import { WorkPicker } from "./work-picker";
import styles from "./builder.module.css";

const b = te.builder;
const h = b.hero;
const f = b.fields;

type Props = Record<string, unknown>;
export type ChangeProps = (label: string, update: (props: Props) => Props, group?: string) => void;

export interface FormContext {
  blockId: string;
  site: SiteData;
  version: ColourVersion;
  change: ChangeProps;
}

const set = (ctx: FormContext, key: string, label: string) => (value: unknown) =>
  ctx.change(b.steps.edit(label), (p) => ({ ...p, [key]: value }), `${ctx.blockId}.${key}`);

function Walls({ ctx, walls }: { ctx: FormContext; walls: SurfaceWalls }) {
  return (
    <Group title={b.walls.title} summary={t.settings.colourVersions[ctx.version]} onReset={() => ctx.change(b.steps.reset(b.walls.title), (p) => ({ ...p, walls: autoWalls() }))}>
      <SurfaceWallsControl walls={walls} version={ctx.version} onChange={(w) => ctx.change(b.steps.edit(b.walls.title), (p) => ({ ...p, walls: w }), `${ctx.blockId}.walls`)} />
    </Group>
  );
}

/** Puts these keys back to the schema's defaults. */
const resetKeys = (ctx: FormContext, label: string, defaults: Props, keys: string[]) => () =>
  ctx.change(b.steps.reset(label), (p) => ({ ...p, ...Object.fromEntries(keys.map((k) => [k, defaults[k]])) }));

export function TextForm({ ctx, props, defaults }: { ctx: FormContext; props: Props; defaults: Props }) {
  return (
    <>
      <Group title={f.text} open onReset={resetKeys(ctx, f.text, defaults, ["title", "body", "quote"])}>
        <TextField label={f.title} value={String(props.title ?? "")} onChange={set(ctx, "title", f.title)} />
        <TextField label={f.text} hint={f.textHint} value={String(props.body ?? "")} multiline rows={8} onChange={set(ctx, "body", f.text)} />
        <TextField label={f.quote} hint={f.quoteHint} value={String(props.quote ?? "")} multiline rows={2} onChange={set(ctx, "quote", f.quote)} />
      </Group>
      <Walls ctx={ctx} walls={props.walls as SurfaceWalls} />
    </>
  );
}

export function RecentForm({ ctx, props, defaults }: { ctx: FormContext; props: Props; defaults: Props }) {
  return (
    <>
      <Group title={f.text} open onReset={resetKeys(ctx, f.text, defaults, ["title", "count"])}>
        <TextField label={f.title} value={String(props.title ?? "")} onChange={set(ctx, "title", f.title)} />
        <Slider label={f.count} value={Number(props.count)} min={1} max={24} step={1} unit="" onChange={set(ctx, "count", f.count)} />
      </Group>
      <Walls ctx={ctx} walls={props.walls as SurfaceWalls} />
    </>
  );
}

export function HighlightForm({ ctx, props, defaults }: { ctx: FormContext; props: Props; defaults: Props }) {
  return (
    <>
      <Group title={f.text} open onReset={resetKeys(ctx, f.text, defaults, ["title", "intro"])}>
        <TextField label={f.title} value={String(props.title ?? "")} onChange={set(ctx, "title", f.title)} />
        <TextField label={f.intro} value={String(props.intro ?? "")} multiline rows={3} onChange={set(ctx, "intro", f.intro)} />
      </Group>
      <Group title={h.works} open>
        <WorkPicker label={h.works} ids={props.works as string[]} min={1} whenNone={4} max={24} works={ctx.site.works} onChange={set(ctx, "works", h.works)} />
      </Group>
      <Walls ctx={ctx} walls={props.walls as SurfaceWalls} />
    </>
  );
}

export function StripForm({ ctx, props, defaults }: { ctx: FormContext; props: Props; defaults: Props }) {
  return (
    <Group title={f.text} open onReset={resetKeys(ctx, f.text, defaults, ["title", "text"])}>
      <TextField label={f.title} value={String(props.title ?? "")} onChange={set(ctx, "title", f.title)} />
      <TextField label={f.stripText} value={String(props.text ?? "")} onChange={set(ctx, "text", f.stripText)} />
    </Group>
  );
}

// ---- The hero

const STYLE_DEFAULTS = heroSchema.parse({});
const WORK_LIMITS: Record<HeroStyle, [number, number]> = { seina: [1, 1], lahikuva: [1, 1], ripustus: [3, 5], varikentta: [1, 1], vuorottelu: [2, 6], panoraama: [1, 1] };
const colours = (w: PublicArtworkCard) => w.picture ?? { averageColour: "#8a8a8a", palette: [] };

/** The worse of the two read-outs, for a phone and a computer. */
function readOut(s: PanoramaSettings & { height: PanoramaHeight }, work: PublicArtworkCard | undefined) {
  if (!work?.picture) return null;
  const picture = { ...work.picture, luminance: work.picture.luminance ?? null };
  const notes = [
    readability(s, picture, estimatedView(s.height, { w: 390, h: 844 })),
    readability(s, picture, estimatedView(s.height, { w: 1440, h: 900 }))
  ].sort((a, b2) => a.ratio - b2.ratio);
  return readNote(notes[0]!);
}

export function HeroForm({ ctx, props }: { ctx: FormContext; props: HeroProps }) {
  const style = props.style;
  const s = props[style] as Props & { works: string[] };
  const [min, max] = WORK_LIMITS[style];
  const works = pickWorks(ctx.site, s.works, min, max);
  const first = works[0];
  const defaults = STYLE_DEFAULTS[style] as Props;
  const setS = (key: string, label: string) => (value: unknown) =>
    ctx.change(b.steps.edit(label), (p) => ({ ...p, [style]: { ...(p[style] as Props), [key]: value } }), `${ctx.blockId}.${style}.${key}`);
  const resetS = (label: string, keys: string[]) => () =>
    ctx.change(b.steps.reset(label), (p) => ({ ...p, [style]: { ...(p[style] as Props), ...Object.fromEntries(keys.map((k) => [k, defaults[k]])) } }));
  const autoWall = first ? wallFor(colours(first)) : null;
  const read = style === "panoraama" ? readOut(s as unknown as PanoramaSettings & { height: PanoramaHeight }, first) : null;

  return (
    <>
      <Group title={h.style} summary={t.blocks.hero.styles[style]} open>
        <p className="hint">{h.styleHint}</p>
        <div className={styles.styles} role="radiogroup" aria-label={h.style}>
          {HERO_STYLES.map((key) => (
            <label key={key} className={styles.styleOption}>
              <input
                type="radio"
                name={`${ctx.blockId}-style`}
                checked={style === key}
                onChange={() => ctx.change(b.steps.edit(h.style), (p) => ({ ...p, style: key }))}
              />
              <span className={styles.styleThumb}>{HERO_THUMBS[key]}</span>
              <span className={styles.styleName}>{t.blocks.hero.styles[key]}</span>
            </label>
          ))}
        </div>
        <p className="hint">{h.styles[style]}</p>
      </Group>

      <Group title={f.text} open onReset={resetS(f.text, ["eyebrow", "title", "text"])}>
        <TextField label={h.eyebrow} hint={h.eyebrowHint} value={String(s.eyebrow ?? "")} onChange={setS("eyebrow", h.eyebrow)} />
        <TextField label={h.title} hint={h.titleHint(openingName(ctx.site.settings))} value={String(s.title ?? "")} onChange={setS("title", h.title)} />
        <TextField label={h.text} value={String(s.text ?? "")} multiline rows={3} onChange={setS("text", h.text)} />
      </Group>

      <Group title={max === 1 ? h.work : h.works} open>
        <WorkPicker label={max === 1 ? h.work : h.works} ids={s.works} min={min} max={max} works={ctx.site.works} onChange={setS("works", h.works)} />
      </Group>

      <Group title={te.builder.panel} open onReset={resetS(te.builder.panel, Object.keys(defaults).filter((k) => !["works", "eyebrow", "title", "text"].includes(k)))}>
        {style === "seina" ? (
          <>
            <Swatches label={h.wall} value={String(s.wall)} options={[autoSwatch(autoWall), ...herWalls()]} onChange={setS("wall", h.wall)} />
            <Choice label={h.textSide} value={String(s.textSide)} options={[["left", h.left], ["right", h.right]]} onChange={setS("textSide", h.textSide)} />
            <Switch label={h.light} hint={h.lightHint} checked={Boolean(s.light)} onChange={setS("light", h.light)} />
          </>
        ) : null}
        {style === "lahikuva" ? (
          <>
            <PointPicker label={h.focus} hint={h.focusHint} picture={first?.picture ?? null} value={s.focus as { x: number; y: number }} onChange={setS("focus", h.focus)} />
            <Choice label={h.duration} value={String(s.duration)} options={[5, 7, 9, 12].map((n) => [String(n), h.seconds(n)] as [string, string])} onChange={(v) => setS("duration", h.duration)(Number(v))} />
            <Swatches label={h.wall} value={String(s.wall)} options={[autoSwatch(autoWall), ...herWalls()]} onChange={setS("wall", h.wall)} />
          </>
        ) : null}
        {style === "ripustus" ? <Swatches label={h.wall} value={String(s.wall)} options={[autoSwatch(autoWall), ...herWalls()]} onChange={setS("wall", h.wall)} /> : null}
        {style === "varikentta" ? (
          <>
            <Swatches
              label={h.colour}
              note={h.colourHint}
              value={String(s.colour)}
              options={[
                autoSwatch(first ? accentOf(colours(first)) : null),
                ...(first?.picture?.palette ?? []).slice(1, 4).map((hex, i) => ({ value: hex, name: `${h.colour} ${i + 2}`, hex }))
              ]}
              onChange={setS("colour", h.colour)}
            />
            <Choice label={h.side} value={String(s.side)} options={[["right", h.right], ["left", h.left]]} onChange={setS("side", h.side)} />
          </>
        ) : null}
        {style === "vuorottelu" ? (
          <Choice label={h.interval} value={String(s.interval)} options={[4, 6, 8, 10].map((n) => [String(n), h.seconds(n)] as [string, string])} onChange={(v) => setS("interval", h.interval)(Number(v))} />
        ) : null}
        {style === "panoraama" ? (
          <>
            <PointPicker label={h.focal} hint={h.focalHint} picture={first?.picture ?? null} value={s.focus as { x: number; y: number }} onChange={setS("focus", h.focal)} />
            <Slider label={h.zoom} value={Number(s.zoom)} min={1} max={3} step={0.1} unit=" ×" onChange={setS("zoom", h.zoom)} format={(v) => `${v.toFixed(1).replace(".", ",")} ×`} />
            <Slider label={h.blur} value={Number(s.blur)} min={0} max={24} step={1} unit=" px" onChange={setS("blur", h.blur)} />
            <Slider label={h.contrast} value={Number(s.contrast)} min={40} max={160} step={5} unit=" %" onChange={setS("contrast", h.contrast)} />
            <Slider label={h.opacity} value={Number(s.opacity)} min={0} max={100} step={5} unit=" %" onChange={setS("opacity", h.opacity)} />
            <Swatches label={h.bg} value={String(s.bg)} options={panoramaBackgrounds(null)} onChange={setS("bg", h.bg)} />
            <Choice label={h.ink} value={String(s.ink)} options={Object.entries(h.inks) as [string, string][]} onChange={setS("ink", h.ink)} />
            <Choice label={h.height} value={String(s.height)} options={Object.entries(h.heights) as [string, string][]} onChange={setS("height", h.height)} />
            {read ? (
              <div className={styles.control}>
                <span className={styles.label}>{h.readability}</span>
                <p className={styles.read} data-level={read.level} role="status" aria-live="polite">
                  {read.text}
                </p>
                <p className="hint">{h.readabilityHint}</p>
              </div>
            ) : null}
          </>
        ) : null}
        {!first ? <p className="hint">{h.noWork}</p> : null}
      </Group>
    </>
  );
}
