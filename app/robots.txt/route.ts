import { publicRoute } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { publicSettings } from "@/lib/public/queries";
import { siteOrigin } from "@/lib/request";

// Crawling stays allowed even while the site is hidden: a crawler must be able to read the noindex to obey it.
export const GET = publicRoute(async (request) => {
  const settings = await publicSettings(db());
  const lines = ["User-agent: *", "Allow: /"];
  if (settings.searchVisible) lines.push(`Sitemap: ${new URL("/sitemap.xml", siteOrigin(request.headers) ?? request.url).href}`);
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
});

// Answered per request, from the database; never rendered at build time.
export const dynamic = "force-dynamic";
