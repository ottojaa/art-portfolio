import { Fragment } from "react";
import { Hang, type WallScale } from "@/components/public/hang";
import { WorksWall } from "@/components/public/works-wall";
import type { PageContent } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES, type ColourFamily } from "@/lib/photos/families";
import { outerSize } from "@/lib/public/artwork-facts";
import { blockSection } from "@/lib/public/block-surface";
import { renderBlocks, type RenderedBlock } from "@/lib/public/render-blocks";
import type { SiteData } from "@/lib/public/types";
import { showsWork } from "@/lib/public/works-query";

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

const SCALE: WallScale = { desktop: 3, phone: 1.6 };

/** The picture's width in either view: true size, or 300 px tall. */
function sizes(work: Parameters<typeof outerSize>[0]) {
  const o = outerSize(work);
  return `(max-width: 760px) 100vw, ${Math.max(Math.round(o.w * SCALE.desktop), Math.round((o.w / o.h) * 300))}px`;
}

/** The colour families the filter offers: those some work has, or none when she has turned the filter off. */
export function filterFamilies(site: SiteData): ColourFamily[] | null {
  const present = new Set(site.works.flatMap((w) => w.colours));
  return site.settings.colourFilter ? COLOUR_FAMILIES.filter((c) => present.has(c)) : null;
}

/** All works on one wall, with the colour filter. `picked` are the colours asked for in the address. */
export function WorksView({ site, picked }: { site: SiteData; picked: ColourFamily[] }) {
  const { settings, works } = site;
  const families = filterFamilies(site);
  const shown = families ? picked.filter((c) => families.includes(c)) : [];
  return (
    <WorksWall
      attrs={blockSection("works", t.site.allWorks, settings.allWorksWalls, 0)}
      title={t.site.allWorks}
      total={works.length}
      colours={works.map((w) => w.colours)}
      families={families}
    >
      {works.length === 0 ? <p className="works-empty">{t.site.noWorksYet}</p> : null}
      <div className="wall-grid">
        {works.map((work, i) => (
          <Hang key={work.id} work={work} scale={SCALE} index={i} evenSizes={sizes(work)} hidden={!showsWork(work.colours, shown)} />
        ))}
      </div>
    </WorksWall>
  );
}
