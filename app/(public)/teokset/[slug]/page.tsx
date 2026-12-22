import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { HeartButton } from "@/components/heart-button";
import { Picture } from "@/components/picture";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { formatSize } from "@/lib/format";
import { t } from "@/lib/labels";
import { publicArtworkBySlug } from "@/lib/public/queries";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await publicArtworkBySlug(db(), decodeURIComponent((await params).slug));
  return found ? { title: found.artwork.title } : {};
}

const label = <T extends string>(map: Record<string, string>, key: T) => map[key] ?? key;

export default publicPage(async ({ params }: Props) => {
  const slug = decodeURIComponent((await params).slug);
  const found = await publicArtworkBySlug(db(), slug);
  if (!found) notFound();
  // An old address (from before a rename) moves to the current one.
  if (found.canonicalSlug !== slug) permanentRedirect(`/teokset/${found.canonicalSlug}`);
  const work = found.artwork;
  const media = work.media.map((m) => label(t.artwork.knownMedia, m));
  return (
    <article>
      <h1>{work.title}</h1>
      {work.pictures.map((picture) => (
        <Picture key={picture.renditionId} {...picture} alt={work.title} />
      ))}
      <dl>
        {work.year ? (
          <>
            <dt>{t.artwork.year}</dt>
            <dd>{work.year}</dd>
          </>
        ) : null}
        {work.widthCm && work.heightCm ? (
          <>
            <dt>{t.artwork.size}</dt>
            <dd>{formatSize(work.widthCm, work.heightCm)}</dd>
          </>
        ) : null}
        <dt>{t.artwork.support}</dt>
        <dd>{work.support === "muu" && work.supportOther ? work.supportOther : label(t.artwork.supports, work.support)}</dd>
        {media.length ? (
          <>
            <dt>{t.artwork.media}</dt>
            <dd>{media.join(", ")}</dd>
          </>
        ) : null}
        {work.frame ? (
          <>
            <dt>{t.artwork.frame}</dt>
            <dd>{label(t.artwork.frameKinds, work.frame)}</dd>
          </>
        ) : null}
        {work.glazing !== "ei" ? (
          <>
            <dt>{t.artwork.glazing}</dt>
            <dd>{label(t.artwork.glazings, work.glazing)}</dd>
          </>
        ) : null}
        {work.mat ? (
          <>
            <dt>{t.artwork.mat}</dt>
            <dd>{work.matWidthCm ? `${work.matWidthCm} cm` : t.artwork.mat}</dd>
          </>
        ) : null}
        {work.hangsBothWays ? <dd>{t.artwork.hangsBothWays}</dd> : null}
        {work.colours.length ? (
          <>
            <dt>{t.artwork.colours}</dt>
            <dd>{work.colours.map((c) => label(t.colours, c)).join(", ")}</dd>
          </>
        ) : null}
        {work.colourNote ? <dd>{work.colourNote}</dd> : null}
        {work.given ? <dd>{t.artwork.given}</dd> : null}
      </dl>
      {work.description.split(/\n{2,}/).filter(Boolean).map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
      {work.given ? null : <HeartButton artworkId={work.id} />}
    </article>
  );
});
