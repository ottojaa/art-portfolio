// What Julkaise will change, in a few plain sentences: the draft against what is public now. Pure, for the editors'
// question before publishing, and tested.
import { blockDefinition } from "@/blocks";
import { t, te } from "@/lib/labels";
import type { PageContent, SiteSettings, StoredBlock } from "./content";

const c = te.builder.changes;
const MAX = 8;

/** A section as she knows it: its kind, and its own heading if it has one. */
export function blockName(block: StoredBlock): string {
  const kind = (te.builder.types as Record<string, { name: string }>)[block.type]?.name ?? blockDefinition(block.type)?.label ?? block.type;
  const props = (block.props ?? {}) as Record<string, unknown>;
  if (block.type === "hero") {
    const style = props.style as keyof typeof t.blocks.hero.styles | undefined;
    return style && t.blocks.hero.styles[style] ? `${kind} (${t.blocks.hero.styles[style]})` : kind;
  }
  const title = typeof props.title === "string" ? props.title.trim() : "";
  return title ? `${kind} ”${title}”` : kind;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function capped(lines: string[]) {
  return lines.length > MAX ? [...lines.slice(0, MAX - 1), `… ${lines.length - MAX + 1} muuta`] : lines;
}

/** A page's changes. `before` is null when it has never been published (visitors then see the starter as the home page). */
export function pageChanges(before: PageContent | null, after: PageContent, isHome = false): string[] {
  if (!before) return [isHome ? te.builder.publish.firstHome : te.builder.publish.firstTime];
  const lines: string[] = [];
  if (before.title !== after.title) lines.push(c.title(before.title, after.title));
  if (before.inMenu !== after.inMenu) lines.push(c.inMenu(after.inMenu));
  const old = new Map(before.blocks.map((b) => [b.id, b]));
  const now = new Map(after.blocks.map((b) => [b.id, b]));
  for (const block of after.blocks) {
    const was = old.get(block.id);
    if (!was) lines.push(c.added(blockName(block)));
    else if (Boolean(was.hidden) !== Boolean(block.hidden)) lines.push(block.hidden ? c.hidden(blockName(block)) : c.shown(blockName(block)));
    else if (!same(was.props, block.props) || was.v !== block.v) lines.push(c.changed(blockName(block)));
  }
  for (const block of before.blocks) if (!now.has(block.id)) lines.push(c.removed(blockName(block)));
  const keptBefore = before.blocks.filter((b) => now.has(b.id)).map((b) => b.id);
  const keptAfter = after.blocks.filter((b) => old.has(b.id)).map((b) => b.id);
  if (keptBefore.join() !== keptAfter.join()) lines.push(c.order);
  return lines.length ? capped(lines) : [c.none];
}

const names = te.look.fieldNames;

/** The look's changes, by setting. `before` is null before the first Julkaise (the site shows the defaults then). */
export function settingsChanges(before: SiteSettings | null, after: SiteSettings, defaults: SiteSettings): string[] {
  const base = before ?? defaults;
  const lines: string[] = [];
  for (const key of Object.keys(names) as (keyof typeof names)[]) {
    if (same(base[key], after[key])) continue;
    if (key === "colourVersion") {
      lines.push(`${names.colourVersion}: ${t.settings.colourVersions[base.colourVersion]} → ${t.settings.colourVersions[after.colourVersion]}`);
    } else if (key === "siteName" || key === "artist") {
      lines.push(`${names[key]}: ”${base[key]}” → ”${after[key]}”`);
    } else if (typeof after[key] === "boolean") {
      lines.push(`${names[key]}: ${after[key] ? "päälle" : "pois"}`);
    } else {
      lines.push(c.setting(names[key]));
    }
  }
  return lines.length ? capped(lines) : [c.none];
}

/** How many of the look's settings differ from what is public. */
export const settingsChangeCount = (before: SiteSettings | null, after: SiteSettings, defaults: SiteSettings) =>
  (Object.keys(names) as (keyof typeof names)[]).filter((key) => !same((before ?? defaults)[key], after[key])).length;
