import type { CmsPicture } from "@/lib/artworks/cms-view";
import { pictureUrl, srcSet } from "@/lib/pictures";
import styles from "./artwork-picture.module.css";

export const fitPlain = styles.fitPlain;

/**
 * A painting's web picture in the CMS, over its blurred preview. With `fit`, it fits whole inside its tile (which
 * must be position: relative); otherwise the caller sizes it.
 */
export function ArtworkPicture({ picture, sizes, className, alt = "", eager = false, fit = false }: { picture: CmsPicture; sizes: string; className?: string; alt?: string; eager?: boolean; fit?: boolean }) {
  const fallback = picture.files.filter((f) => f.format === "webp").at(-1);
  return (
    <picture className={fit ? styles.fit : undefined}>
      <source type="image/avif" srcSet={srcSet(picture.renditionId, picture.files, "avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet(picture.renditionId, picture.files, "webp")} sizes={sizes} />
      <img
        className={className}
        src={fallback ? pictureUrl(picture.renditionId, fallback.file) : undefined}
        alt={alt}
        width={picture.width}
        height={picture.height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        style={{ backgroundImage: `url(${picture.lqip})`, backgroundSize: "cover" }}
      />
    </picture>
  );
}
