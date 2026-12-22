import Link from "next/link";
import { ArtworkCard } from "@/components/artwork-card";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES } from "@/lib/photos/families";
import { publicArtworkCards } from "@/lib/public/queries";

export const metadata = { title: t.site.allWorks };

export default publicPage(async ({ searchParams }: { searchParams: Promise<{ vari?: string }> }) => {
  const { vari } = await searchParams;
  const colour = COLOUR_FAMILIES.find((family) => family === vari);
  const works = await publicArtworkCards(db(), { colour });
  return (
    <>
      <h1>{t.site.allWorks}</h1>
      <p>
        {t.artwork.colours}:{" "}
        {COLOUR_FAMILIES.map((family) => (
          <span key={family}>
            <Link href={colour === family ? "/teokset" : `/teokset?vari=${encodeURIComponent(family)}`}>
              {colour === family ? <strong>{t.colours[family]}</strong> : t.colours[family]}
            </Link>{" "}
          </span>
        ))}
      </p>
      {works.length === 0 ? <p>{t.site.noWorksYet}</p> : null}
      <ul>
        {works.map((work) => (
          <li key={work.id}>
            <ArtworkCard work={work} />
          </li>
        ))}
      </ul>
    </>
  );
});
