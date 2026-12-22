import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { HOME_SLUG } from "@/lib/documents/repo";
import { t } from "@/lib/labels";
import { pageMetadata } from "@/lib/public/metadata";
import { publicPageContent } from "@/lib/public/queries";
import { renderBlocks } from "@/lib/public/render-blocks";
import { loadSiteData } from "@/lib/public/site-data";

type Props = { params: Promise<{ sivu: string }> };

const find = async (sivu: string) => (sivu === HOME_SLUG ? undefined : publicPageContent(db(), decodeURIComponent(sivu)));

/** The page's first words, for its description. */
function summary(blocks: { props: unknown }[]): string | undefined {
  for (const block of blocks) {
    const body = (block.props as { body?: unknown } | null)?.body;
    if (typeof body === "string" && body.trim()) {
      const text = body.trim().replace(/\s+/g, " ");
      return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text;
    }
  }
  return undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [content, site] = await Promise.all([find((await params).sivu), loadSiteData()]);
  if (!content) return {};
  return pageMetadata({
    title: content.title,
    description: summary(content.blocks) ?? t.site.description(site.settings.artist),
    siteName: site.settings.siteName
  });
}

export default publicPage(async ({ params }: Props) => {
  const [content, site] = await Promise.all([find((await params).sivu), loadSiteData()]);
  if (!content) notFound();
  return (
    <div className="p-page">
      <h1 className="sr-only">{content.title}</h1>
      {renderBlocks(content.blocks, site)}
    </div>
  );
});
