import { cache } from "react";
import { db } from "@/lib/db";
import { publicArtworkCards, publicSettings } from "./queries";
import type { SiteData } from "./types";

/** The published works and settings every public page draws from, read once per request. */
export const loadSiteData = cache(async (): Promise<SiteData> => {
  const [settings, works, newest] = await Promise.all([
    publicSettings(db()),
    publicArtworkCards(db()),
    publicArtworkCards(db(), { newestFirst: true })
  ]);
  return { settings, works, newest };
});
