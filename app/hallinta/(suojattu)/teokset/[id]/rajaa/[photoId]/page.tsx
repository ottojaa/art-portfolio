import Link from "next/link";
import { notFound } from "next/navigation";
import { CropEditor } from "@/components/cms/crop/crop-editor";
import { Icon } from "@/components/cms/icons";
import page from "@/components/cms/page.module.css";
import { cmsArtwork } from "@/lib/artworks/cms-view";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";

export default cmsPage(async ({ params }) => {
  const { id, photoId } = await params;
  const artwork = typeof id === "string" ? await cmsArtwork(db(), id).catch(() => undefined) : undefined;
  const photo = artwork?.photos.find((p) => p.id === photoId);
  if (!artwork || !photo || artwork.deletedAt) notFound();
  return (
    <>
      <Link href={`/hallinta/teokset/${artwork.id}`} className={page.back}>
        <Icon name="left" size={20} />
        {artwork.input.title}
      </Link>
      <h1>{t.studio.crop.title}</h1>
      <CropEditor
        artworkId={artwork.id}
        revision={artwork.revision}
        input={artwork.input}
        published={artwork.status === "published"}
        photo={{ id: photo.id, width: photo.originalWidth, height: photo.originalHeight, corners: photo.corners, adjust: photo.adjust }}
      />
    </>
  );
});
