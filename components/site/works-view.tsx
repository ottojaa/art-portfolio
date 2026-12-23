// The all-works page: every work on one wall, with the colour filter.
import { Hang, type WallScale } from "@/components/public/hang";
import { Opening } from "@/components/public/opening";
import { WorksWall } from "@/components/public/works-wall";
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES, type ColourFamily } from "@/lib/photos/families";
import { outerSize } from "@/lib/public/artwork-facts";
import { blockSection } from "@/lib/public/block-surface";
import type { SiteData } from "@/lib/public/types";
import { showsWork } from "@/lib/public/works-query";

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

/** All works on one wall, with the colour filter; before the first one, the opening wall. `picked` are the colours asked for in the address. */
export function WorksView({ site, picked }: { site: SiteData; picked: ColourFamily[] }) {
  const { settings, works } = site;
  if (!works.length) return <Opening title={t.site.allWorks} site={site} />;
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
      <div className="wall-grid">
        {works.map((work, i) => (
          <Hang key={work.id} work={work} scale={SCALE} index={i} evenSizes={sizes(work)} hidden={!showsWork(work.colours, shown)} />
        ))}
      </div>
    </WorksWall>
  );
}
