import { db } from "@/lib/db";
import { publicSettings } from "@/lib/public/queries";

const CACHE_MS = 5000;
let cached: { visible: boolean; at: number } | undefined;

/** Whether the published settings let search engines index the site. Read at most every 5 s; any error: hidden. */
export async function searchVisible(now = Date.now()): Promise<boolean> {
  if (cached && now - cached.at < CACHE_MS) return cached.visible;
  try {
    const visible = (await publicSettings(db())).searchVisible;
    cached = { visible, at: now };
    return visible;
  } catch (error) {
    console.error("Could not read the search setting; answering noindex.", error);
    return false;
  }
}

/** Forgets the cached answer, so the next request reads the setting again. */
export function forgetSearchVisibility() {
  cached = undefined;
}
