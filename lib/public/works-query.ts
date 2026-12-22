import { COLOUR_FAMILIES, type ColourFamily } from "@/lib/photos/families";

// The all-works page keeps its view in the address, so a filtered view can be shared and comes back with Back:
// ?vari=punainen,sininen picks colours (a work shows if it has any of them), ?nakyma=tasa shows even sizes.

export interface WorksView {
  colours: ColourFamily[];
  even: boolean;
}

type Params = URLSearchParams | Record<string, string | string[] | undefined>;
const get = (params: Params, key: string) => {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value.join(",") : value) ?? "";
};

/** Reads the view from the address. Unknown colours and values are ignored; the colours come in the filter's order. */
export function parseWorksView(params: Params): WorksView {
  const asked = new Set(get(params, "vari").split(",").map((c) => c.trim().toLowerCase()));
  return { colours: COLOUR_FAMILIES.filter((c) => asked.has(c)), even: get(params, "nakyma") === "tasa" };
}

/** The address's query for a view: empty for the plain view. */
export function worksViewQuery(view: WorksView): string {
  const params = new URLSearchParams();
  if (view.colours.length) params.set("vari", view.colours.join(","));
  if (view.even) params.set("nakyma", "tasa");
  const query = params.toString().replace(/%2C/g, ",");
  return query ? `?${query}` : "";
}

/** Whether a work with these colours shows when these are picked. */
export const showsWork = (workColours: readonly string[], picked: readonly string[]) =>
  picked.length === 0 || picked.some((c) => workColours.includes(c));
