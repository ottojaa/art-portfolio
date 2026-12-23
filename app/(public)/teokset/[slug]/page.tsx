import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArtworkView } from "@/components/site/artwork-view";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { artistName } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { paintingSize, sizeText } from "@/lib/public/artwork-facts";
import { pageMetadata } from "@/lib/public/metadata";
import { publicArtworkBySlug } from "@/lib/public/queries";
import { loadSiteData } from "@/lib/public/site-data";
import type { PublicArtwork } from "@/lib/public/types";

type Props = { params: Promise<{ slug: string }> };

const find = async (params: Props["params"]) => publicArtworkBySlug(db(), decodeURIComponent((await params).slug));

function describe(work: PublicArtwork): string {
  const text = work.description.trim().replace(/\s+/g, " ");
  if (text) return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text;
  return [work.year, work.widthCm && work.heightCm ? sizeText(paintingSize(work)) : null].filter(Boolean).join(" · ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [found, site] = await Promise.all([find(params), loadSiteData()]);
  if (!found) return {};
  const work = found.artwork;
  return pageMetadata({
    title: work.title,
    description: describe(work) || t.site.description(artistName(site.settings)),
    picture: work.picture,
    siteName: site.settings.siteName
  });
}

export default publicPage(async ({ params }: Props) => {
  const slug = decodeURIComponent((await params).slug);
  const [found, site] = await Promise.all([publicArtworkBySlug(db(), slug), loadSiteData()]);
  if (!found) notFound();
  // An old address (from before a rename) moves to the current one.
  if (found.canonicalSlug !== slug) permanentRedirect(`/teokset/${found.canonicalSlug}`);
  return <ArtworkView work={found.artwork} site={site} />;
});
