import Link from "next/link";
import type { CSSProperties } from "react";
import { BackLink } from "@/components/public/back-link";
import { Framed } from "@/components/public/framed";
import { HeartButton } from "@/components/public/heart-button";
import { Icon } from "@/components/public/icon";
import { Picture } from "@/components/public/picture";
import { ViewButton } from "@/components/public/view-button";
import { RoomSlot } from "@/components/room/room-slot";
import { artistName } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { framing, labelRows, outerSize } from "@/lib/public/artwork-facts";
import type { ViewerEntry } from "@/lib/public/queries";
import type { PublicArtwork, PublicArtworkCard, SiteData } from "@/lib/public/types";
import { roomPictureSizes } from "@/lib/room/layout";
import { roomFor } from "@/lib/room/settings";
import { pageWallFor } from "@/lib/room/walls";
import { accentOf, artworkSurface, surfaceAttributes } from "@/lib/site/colour";

function withoutLuminance(picture: NonNullable<PublicArtwork["picture"]>): ViewerEntry["picture"] {
  const { renditionId, width, height, files, lqip, averageColour, palette } = picture;
  return { renditionId, width, height, files, lqip, averageColour, palette };
}

/** The works before and after this one in her order, going round at the ends. */
function neighbours(works: PublicArtworkCard[], id: string) {
  const i = works.findIndex((w) => w.id === id);
  if (i < 0 || works.length < 2) return null;
  return { prev: works[(i - 1 + works.length) % works.length]!, next: works[(i + 1) % works.length]! };
}

function Neighbour({ work, dir }: { work: PublicArtworkCard; dir: "prev" | "next" }) {
  return (
    // in place of this page, so Back goes to where the visitor came from rather than through every work seen
    <Link prefetch replace className={`nb nb-${dir}`} href={`/teokset/${work.slug}`}>
      <span className="nb-k">{dir === "prev" ? `←\u00a0${t.work.prev}` : `${t.work.next}\u00a0→`}</span>
      {work.picture ? <Picture picture={work.picture} alt="" slug={work.slug} sizes="88px" /> : null}
      <span className="nb-t">{work.title}</span>
    </Link>
  );
}

/** One work's page: the painting on its wall, its label, more photos, the room, and the works beside it. */
export function ArtworkView({ work, site }: { work: PublicArtwork; site: SiteData }) {
  const { picture } = work;
  const accent = picture ? accentOf(picture) : "#888888";
  const surface = artworkSurface(work, picture);
  const outer = outerSize(work);
  const near = neighbours(site.works, work.id);
  const entry: ViewerEntry | null = picture
    ? {
        slug: work.slug,
        title: work.title,
        year: work.year,
        widthCm: work.widthCm,
        heightCm: work.heightCm,
        turnable: work.hangsBothWays,
        wallColour: work.wallColour,
        valoTint: work.valoTint,
        picture: withoutLuminance(picture)
      }
    : null;
  const painting = picture ? (
    <Framed work={work}>
      <Picture picture={picture} alt={`${work.title}${work.year ? `, ${work.year}` : ""}`} slug={work.slug} morph priority sizes="(max-width: 760px) 100vw, 70vw" />
    </Framed>
  ) : (
    <span className="no-photo">{t.artwork.noPhoto}</span>
  );
  const paragraphs = work.description.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const accentStyle = { "--accent": accent } as CSSProperties;

  return (
    <article className="p-work" data-block={`work:${work.slug}`} data-block-title={work.title} {...surfaceAttributes(surface)} data-amb={accent}>
      <BackLink />
      <div className="work-wall" data-view-scope="" style={accentStyle}>
        {entry ? (
          <ViewButton
            entry={entry}
            className="canvas work-canvas"
            style={{ "--ar": outer.w / outer.h, "--accent": accent } as CSSProperties}
            label={`${t.work.look}: ${work.title}`}
          >
            {painting}
          </ViewButton>
        ) : (
          <div className="canvas work-canvas" style={{ "--ar": outer.w / outer.h } as CSSProperties}>
            {painting}
          </div>
        )}
      </div>
      <aside className="placard" style={accentStyle}>
        {artistName(site.settings) ? <p className="artist">{artistName(site.settings)}</p> : null}
        <h1>
          <em>{work.title}</em>
          {work.year ? `, ${work.year}` : ""}
        </h1>
        <dl>
          {labelRows(work).map((row) => (
            <div key={row.key} style={{ display: "contents" }}>
              <dt>{row.key}</dt>
              <dd>
                {row.value}
                {row.sub ? (
                  <>
                    <br />
                    <span className="sub">{row.sub}</span>
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
        {work.colourNote ? <p className="colour-note">{work.colourNote}</p> : null}
        {paragraphs.map((p, i) => (
          <p key={i} className="story">
            {p}
          </p>
        ))}
        {picture ? (
          <p className="work-pal" aria-hidden="true">
            {picture.palette.map((c, i) => (
              <span key={i} style={{ "--c": c, "--i": i } as CSSProperties} />
            ))}
          </p>
        ) : null}
        <div className="actions">
          {work.given ? (
            <span className="given" title={t.work.givenLong}>
              {t.artwork.given}
            </span>
          ) : (
            <HeartButton artworkId={work.id} title={work.title} />
          )}
          {entry ? (
            <ViewButton entry={entry} className="look">
              <Icon name="plus" />
              {t.work.look}
            </ViewButton>
          ) : null}
        </div>
        {work.given ? <p className="given-note">{t.work.givenLong}</p> : null}
      </aside>
      {work.pictures.length > 1 ? (
        <div className="work-photos">
          {work.pictures.slice(1).map((p) => (
            <figure key={p.renditionId}>
              <Picture picture={p} alt={`${work.title}, ${t.work.detail}`} sizes="(max-width: 760px) 100vw, 420px" />
            </figure>
          ))}
        </div>
      ) : null}
      {/* The painting at true size in a room, and on the visitor's own wall: only for a work with a size. */}
      {picture && work.widthCm && work.heightCm ? (
        <RoomSlot
          artwork={{
            id: work.id,
            title: work.title,
            outerCm: outer,
            framed: framing(work).kind !== "none",
            turnable: work.hangsBothWays
          }}
          painting={
            // its own copy of the picture: not the page's main one, so page transitions never pick it up
            <Framed work={work}>
              <Picture picture={picture} alt="" sizes={roomPictureSizes(outer)} />
            </Framed>
          }
          settings={roomFor(site.settings.room, work.room)}
          pageWall={pageWallFor(site.settings.colourVersion, surface, accent)}
        />
      ) : null}
      {near ? (
        <nav className="neighbours" aria-label={t.work.otherWorks}>
          {near.prev.id === near.next.id ? null : <Neighbour work={near.prev} dir="prev" />}
          <Neighbour work={near.next} dir="next" />
        </nav>
      ) : null}
    </article>
  );
}
