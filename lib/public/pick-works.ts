import { z } from "zod";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";

/** A list of chosen works, by id. */
export const workIds = (max: number) => z.array(z.string().min(1).max(64)).max(max).catch([]);

/**
 * The chosen works that are published, in her chosen order; if fewer than `min` remain (none chosen yet, or some
 * hidden since), topped up with the newest works that have a picture.
 */
export function pickWorks(site: SiteData, ids: string[], min: number, max = Math.max(min, ids.length)): PublicArtworkCard[] {
  const byId = new Map(site.works.map((w) => [w.id, w]));
  const chosen = [...new Set(ids)].map((id) => byId.get(id)).filter((w): w is PublicArtworkCard => Boolean(w));
  for (const work of site.newest) {
    if (chosen.length >= min) break;
    if (work.picture && !chosen.includes(work)) chosen.push(work);
  }
  return chosen.slice(0, max);
}
