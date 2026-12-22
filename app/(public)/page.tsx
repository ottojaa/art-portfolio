import type { Metadata } from "next";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { pageMetadata } from "@/lib/public/metadata";
import { publicHomeContent } from "@/lib/public/queries";
import { renderBlocks } from "@/lib/public/render-blocks";
import { loadSiteData } from "@/lib/public/site-data";

export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSiteData();
  return pageMetadata({
    description: t.site.description(site.settings.artist),
    picture: site.newest.find((w) => w.picture)?.picture,
    siteName: site.settings.siteName
  });
}

export default publicPage(async () => {
  const [content, site] = await Promise.all([publicHomeContent(db()), loadSiteData()]);
  const blocks = content ? renderBlocks(content.blocks, site) : [];
  const heroFirst = content?.blocks[0]?.type === "hero" && blocks.length > 0;
  return (
    <>
      {heroFirst ? null : <h1 className="sr-only">{site.settings.siteName}</h1>}
      {blocks}
    </>
  );
});
