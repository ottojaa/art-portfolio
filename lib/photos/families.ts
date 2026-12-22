/** The colour families of the colour filter, as found in each painting at upload. */
export const COLOUR_FAMILIES = [
  "punainen",
  "oranssi",
  "keltainen",
  "vihreä",
  "sininen",
  "violetti",
  "vaaleanpunainen",
  "ruskea",
  "musta",
  "valkoinen"
] as const;
export type ColourFamily = (typeof COLOUR_FAMILIES)[number];

/** The colours an artwork shows: those found in its main photo, with her corrections on top. */
export function effectiveColours(found: readonly string[], added: readonly string[], removed: readonly string[]): string[] {
  const set = new Set([...found, ...added]);
  for (const family of removed) set.delete(family);
  return COLOUR_FAMILIES.filter((family) => set.has(family));
}
