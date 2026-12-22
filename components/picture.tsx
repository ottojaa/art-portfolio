import type { RenditionFile } from "@/lib/db/schema";
import { pictureUrl, srcSet } from "@/lib/pictures";

interface Props {
  renditionId: string;
  files: RenditionFile[];
  width: number;
  height: number;
  lqip: string;
  alt: string;
  sizes?: string;
}

/** A painting's picture in AVIF or WebP at the width the screen needs, over its blurred preview. */
export function Picture({ renditionId, files, width, height, lqip, alt, sizes = "100vw" }: Props) {
  const fallback = files.filter((f) => f.format === "webp").at(-1);
  return (
    <picture>
      <source type="image/avif" srcSet={srcSet(renditionId, files, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet(renditionId, files, "webp")} sizes={sizes} />
      <img
        src={fallback ? pictureUrl(renditionId, fallback.file) : undefined}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        style={{ backgroundImage: `url(${lqip})`, backgroundSize: "cover", maxWidth: "100%", height: "auto" }}
      />
    </picture>
  );
}
