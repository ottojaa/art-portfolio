import type { CSSProperties } from "react";
import { pictureUrl, srcSet } from "@/lib/pictures";
import type { PublicPicture } from "@/lib/public/types";

interface Props {
  picture: Pick<PublicPicture, "renditionId" | "files" | "width" | "height" | "lqip"> & Partial<Pick<PublicPicture, "palette">>;
  alt: string;
  /** Which width the slot is on screen, as the `sizes` attribute says it. */
  sizes?: string;
  /** The picture that is the page's main view: loaded first, never lazily. */
  priority?: boolean;
  className?: string;
  /** The artwork it shows: page transitions find a painting by it. */
  slug?: string;
  /** The page's main painting, which a thumbnail on the page before may move into. */
  morph?: boolean;
  style?: CSSProperties;
}

/**
 * A painting's picture in AVIF or WebP at the width the slot needs, with its blurred preview behind it until the
 * file paints. Width and height are always set, so nothing moves when it arrives.
 */
export function Picture({ picture, alt, sizes = "100vw", priority = false, className, slug, morph, style }: Props) {
  const { renditionId, files, width, height, lqip } = picture;
  const fallback = files.filter((f) => f.format === "webp").at(-1);
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet(renditionId, files, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet(renditionId, files, "webp")} sizes={sizes} />
      <img
        className={["art", className].filter(Boolean).join(" ")}
        src={fallback ? pictureUrl(renditionId, fallback.file) : undefined}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding={priority ? "sync" : "async"}
        data-slug={slug}
        data-morph={morph ? "" : undefined}
        style={{ backgroundImage: `url(${lqip})`, ...(picture.palette?.[0] ? { "--accent": picture.palette[0] } : {}), ...style } as CSSProperties}
      />
    </picture>
  );
}
