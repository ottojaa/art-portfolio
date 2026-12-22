import Link from "next/link";
import { Icon } from "@/components/cms/icons";
import page from "@/components/cms/page.module.css";
import { NewArtwork } from "@/components/cms/upload/new-artwork";
import { cmsPage } from "@/lib/auth/guard";
import { t } from "@/lib/labels";

export default cmsPage(async () => (
  <div style={{ maxWidth: "44rem" }}>
    <Link href="/hallinta/teokset" className={page.back}>
      <Icon name="left" size={20} />
      {t.studio.editor.back}
    </Link>
    <h1>{t.studio.upload.title}</h1>
    <p>{t.studio.upload.lead}</p>
    <NewArtwork />
  </div>
));
