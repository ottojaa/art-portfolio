import { publicRoute } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { publicArtworkCards, publicPageLinks, publicSettings } from "@/lib/public/queries";
import { siteOrigin } from "@/lib/request";

// No sitemap at all while the site is hidden from search engines.
export const GET = publicRoute(async (request) => {
  const db_ = db();
  if (!(await publicSettings(db_)).searchVisible) return new Response(null, { status: 404 });
  const [works, pages] = await Promise.all([publicArtworkCards(db_), publicPageLinks(db_)]);
  const origin = siteOrigin(request.headers) ?? request.url;
  const paths = ["/", "/teokset", ...pages.map((p) => `/${p.slug}`), ...works.map((w) => `/teokset/${w.slug}`)];
  const urls = paths.map((p) => `<url><loc>${new URL(p, origin).href}</loc></url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, {
    headers: { "content-type": "application/xml; charset=utf-8" }
  });
});

// Answered per request, from the database; never rendered at build time.
export const dynamic = "force-dynamic";
