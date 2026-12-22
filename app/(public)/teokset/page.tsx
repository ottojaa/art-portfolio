import type { Metadata } from "next";
import { Hang, type WallScale } from "@/components/public/hang";
import { WorksWall } from "@/components/public/works-wall";
import { publicPage } from "@/lib/auth/guard";
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES } from "@/lib/photos/families";
import { outerSize } from "@/lib/public/artwork-facts";
import { blockSection } from "@/lib/public/block-surface";
import { pageMetadata } from "@/lib/public/metadata";
import { loadSiteData } from "@/lib/public/site-data";
import { parseWorksView, showsWork } from "@/lib/public/works-query";

const SCALE: WallScale = { desktop: 3, phone: 1.6 };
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

/** The picture's width in either view: true size, or 300 px tall. */
function sizes(work: Parameters<typeof outerSize>[0]) {
  const o = outerSize(work);
  return `(max-width: 760px) 100vw, ${Math.max(Math.round(o.w * SCALE.desktop), Math.round((o.w / o.h) * 300))}px`;
}

export default publicPage(async ({ searchParams }: Props) => {
  const [site, params] = await Promise.all([loadSiteData(), searchParams]);
  const { settings, works } = site;
  const present = new Set(works.flatMap((w) => w.colours));
  const families = settings.colourFilter ? COLOUR_FAMILIES.filter((c) => present.has(c)) : null;
  const asked = parseWorksView(params);
  const picked = families ? asked.colours.filter((c) => families.includes(c)) : [];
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
          <Hang key={work.id} work={work} scale={SCALE} index={i} evenSizes={sizes(work)} hidden={!showsWork(work.colours, picked)} />
        ))}
      </div>
    </WorksWall>
  );
});
