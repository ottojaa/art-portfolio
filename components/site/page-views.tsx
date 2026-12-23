// The home page and her text pages, drawn from their blocks. The all-works page is in works-view.tsx: a module's
// client components are sent with every page that imports it, so the pages keep apart.
import { Fragment } from "react";
import { Opening } from "@/components/public/opening";
import { openingName, type PageContent } from "@/lib/documents/content";
import { renderBlockList, renderBlocks, type RenderedBlock } from "@/lib/public/render-blocks";
import type { SiteData } from "@/lib/public/types";

const drawn = (list: RenderedBlock[]) => list.map(({ id, node }) => <Fragment key={id}>{node}</Fragment>);

/**
 * The home page: its blocks, with the site's name as the heading when no hero opens the page. Before the first painting,
 * when none of its sections has anything to show yet, the opening wall stands in for them; a page she has emptied stays
 * empty. `rendered` are the blocks already drawn (the CMS's frame draws them itself, to know which element is which block).
 */
export function HomeView({ content, site, rendered }: { content: PageContent; site: SiteData; rendered?: RenderedBlock[] }) {
  const list = rendered ?? renderBlockList(content.blocks, site);
  if (!list.length && !site.works.length && content.blocks.some((b) => !b.hidden)) {
    return <Opening title={openingName(site.settings)} site={site} />;
  }
  const heroFirst = content.blocks.find((b) => b.id === list[0]?.id)?.type === "hero";
  return (
    <>
      {heroFirst ? null : <h1 className="sr-only">{site.settings.siteName}</h1>}
      {drawn(list)}
    </>
  );
}

/** A text page of hers. */
export function TextPageView({ content, site, rendered }: { content: PageContent; site: SiteData; rendered?: RenderedBlock[] }) {
  return (
    <div className="p-page">
      <h1 className="sr-only">{content.title}</h1>
      {rendered ? drawn(rendered) : renderBlocks(content.blocks, site)}
    </div>
  );
}
