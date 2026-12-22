// The home page and her text pages, drawn from their blocks. The all-works page is in works-view.tsx: a module's
// client components are sent with every page that imports it, so the pages keep apart.
import { Fragment } from "react";
import type { PageContent } from "@/lib/documents/content";
import { renderBlocks, type RenderedBlock } from "@/lib/public/render-blocks";
import type { SiteData } from "@/lib/public/types";

const drawn = (list: RenderedBlock[]) => list.map(({ id, node }) => <Fragment key={id}>{node}</Fragment>);

/**
 * The home page: its blocks, with the site's name as the heading when no hero opens the page. `rendered` are the
 * blocks already drawn (the CMS's frame draws them itself, to know which element is which block).
 */
export function HomeView({ content, site, rendered }: { content: PageContent | undefined; site: SiteData; rendered?: RenderedBlock[] }) {
  const blocks = rendered ? drawn(rendered) : content ? renderBlocks(content.blocks, site) : [];
  const heroFirst = content?.blocks.find((b) => !b.hidden)?.type === "hero" && blocks.length > 0;
  return (
    <>
      {heroFirst ? null : <h1 className="sr-only">{site.settings.siteName}</h1>}
      {blocks}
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
