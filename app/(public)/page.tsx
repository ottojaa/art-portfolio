import type { Metadata } from "next";
import { HomeView } from "@/components/site/page-views";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { artistName } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { pageMetadata } from "@/lib/public/metadata";
import { publicHomeContent } from "@/lib/public/queries";
import { loadSiteData } from "@/lib/public/site-data";

export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSiteData();
  return pageMetadata({
    description: t.site.description(artistName(site.settings)),
    picture: site.newest.find((w) => w.picture)?.picture,
    siteName: site.settings.siteName
  });
}

export default publicPage(async () => {
  const [content, site] = await Promise.all([publicHomeContent(db()), loadSiteData()]);
  return <HomeView content={content} site={site} />;
});
