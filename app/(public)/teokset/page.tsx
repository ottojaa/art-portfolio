import type { Metadata } from "next";
import { WorksView } from "@/components/site/page-views";
import { publicPage } from "@/lib/auth/guard";
import { t } from "@/lib/labels";
import { pageMetadata } from "@/lib/public/metadata";
import { loadSiteData } from "@/lib/public/site-data";
import { parseWorksView } from "@/lib/public/works-query";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSiteData();
  return pageMetadata({
    title: t.site.allWorks,
    description: `${t.site.worksCount(site.works.length)}. ${t.site.description(site.settings.artist)}`,
    picture: site.newest.find((w) => w.picture)?.picture,
    siteName: site.settings.siteName
  });
}

export default publicPage(async ({ searchParams }: Props) => {
  const [site, params] = await Promise.all([loadSiteData(), searchParams]);
  return <WorksView site={site} picked={parseWorksView(params).colours} />;
});
