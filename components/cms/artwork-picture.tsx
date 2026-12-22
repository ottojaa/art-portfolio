import type { CmsPicture } from "@/lib/artworks/cms-view";
import { pictureUrl, srcSet } from "@/lib/pictures";

/** A painting's web picture in the CMS, over its blurred preview, fitted into whatever box the caller gives it. */
export function ArtworkPicture({ picture, sizes, className, alt = "", eager = false }: { picture: CmsPicture; sizes: string; className?: string; alt?: string; eager?: boolean }) {
  const fallback = picture.files.filter((f) => f.format === "webp").at(-1);
  return (
    <picture>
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
