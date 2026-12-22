import Link from "next/link";
import { t } from "@/lib/labels";
import type { PublicArtworkCard } from "@/lib/public/types";
import { formatSize } from "@/lib/format";
import { Picture } from "./picture";

export function ArtworkCard({ work }: { work: PublicArtworkCard }) {
  return (
    <Link href={`/teokset/${work.slug}`}>
      {work.picture ? (
        <Picture {...work.picture} alt={work.title} sizes="(min-width: 800px) 33vw, 100vw" />
      ) : (
        <span>{t.artwork.noPhoto}</span>
      )}
      <span>
        {work.title}
        {work.year ? `, ${work.year}` : ""}
      </span>
      {work.widthCm && work.heightCm ? <span> · {formatSize(work.widthCm, work.heightCm)}</span> : null}
      {work.given ? <span> · {t.artwork.given}</span> : null}
    </Link>
  );
}
