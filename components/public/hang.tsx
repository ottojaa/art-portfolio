import Link from "next/link";
import type { CSSProperties } from "react";
import { t } from "@/lib/labels";
import { outerSize, paintingSize, sizeText } from "@/lib/public/artwork-facts";
import type { PublicArtworkCard } from "@/lib/public/types";
import { accentOf } from "@/lib/site/colour";
import { Picture } from "./picture";
import { Framed } from "./framed";

/** Pixels per centimetre the wall is drawn at, on a computer and on a phone (CSS `--k`). */
export interface WallScale {
  desktop: number;
  phone: number;
}

/** The `sizes` of a picture hung at true size: its width in cm times the wall's scale, never wider than the screen. */
export function hangSizes(widthCm: number, scale: WallScale) {
  return `(max-width: 760px) min(100vw, ${Math.round(widthCm * scale.phone)}px), min(100vw, ${Math.round(widthCm * scale.desktop)}px)`;
}

/** A work hung on the wall at its true size (frame and mat included), with its label below. */
export function Hang({
  work,
  scale,
  index = 0,
  evenSizes,
  hidden
}: {
  work: PublicArtworkCard;
  scale: WallScale;
  index?: number;
  /** The `sizes` to use instead of the true-size one, where the wall can also show even sizes. */
  evenSizes?: string;
  hidden?: boolean;
}) {
  const size = paintingSize(work), outer = outerSize(work);
  const accent = work.picture ? accentOf(work.picture) : "#888888";
  return (
    <figure
      className="hang"
      style={{ "--wcm": size.w, "--hcm": size.h, "--owcm": outer.w, "--ohcm": outer.h, "--accent": accent, "--i": index % 6 } as CSSProperties}
      data-reveal="" suppressHydrationWarning
      data-amb={accent}
      data-colours={work.colours.join(" ")}
      hidden={hidden}
    >
      <Link prefetch className="canvas" href={`/teokset/${work.slug}`} aria-label={work.title}>
        <Framed work={work}>
          {work.picture ? (
            <Picture picture={work.picture} alt={work.title} slug={work.slug} sizes={evenSizes ?? hangSizes(outer.w, scale)} />
          ) : (
            <span className="no-photo">{t.artwork.noPhoto}</span>
          )}
        </Framed>
      </Link>
      <figcaption className="label">
        <span className="t">{work.title}</span>
        {work.year ? `, ${work.year}` : ""}
        <br />
        <span className="m">{sizeText(size)}</span>
        {work.given ? (
          <>
            {" · "}
            <span className="given-sm">{t.artwork.given}</span>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}
