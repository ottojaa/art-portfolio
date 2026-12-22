import type { BlockContext } from "@/blocks/define";
import { db } from "@/lib/db";
import { publicArtworkCards } from "./queries";

/** What public blocks may read: published works only. */
export const publicBlockContext: BlockContext = {
  recentArtworks: (count) => publicArtworkCards(db(), { limit: count, newestFirst: true })
};
