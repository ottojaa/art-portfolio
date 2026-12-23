import type { Metadata } from "next";
import { WorksView } from "@/components/site/works-view";
import { publicPage } from "@/lib/auth/guard";
import { artistName } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { pageMetadata } from "@/lib/public/metadata";
import { loadSiteData } from "@/lib/public/site-data";
import { parseWorksView } from "@/lib/public/works-query";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const site = await loadSiteData();
  return pageMetadata({
    title: t.site.allWorks,
    description: `${site.works.length ? `${t.site.worksCount(site.works.length)}. ` : ""}${t.site.description(artistName(site.settings))}`,
    picture: site.newest.find((w) => w.picture)?.picture,
    siteName: site.settings.siteName
  });
}

export default publicPage(async ({ searchParams }: Props) => {
  const [site, params] = await Promise.all([loadSiteData(), searchParams]);
  return <WorksView site={site} picked={parseWorksView(params).colours} />;
});
