import { publicRoute } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { publicViewerEntries } from "@/lib/public/queries";

/** The published works in her order, for stepping through in the full-screen viewer. Public, like the pages. */
export const GET = publicRoute(async () =>
  Response.json(await publicViewerEntries(db()), { headers: { "cache-control": "no-store" } })
);

export const dynamic = "force-dynamic";
