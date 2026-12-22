import { PageList } from "@/components/cms/builder/page-list";
import styles from "@/components/cms/builder/builder.module.css";
import { Notice } from "@/components/cms/notice";
import page from "@/components/cms/page.module.css";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { documentForEditor, ensureCoreDocuments, HOME_SLUG, pagesForEditor } from "@/lib/documents/repo";
import { t, te } from "@/lib/labels";
import { createPageAction } from "../../_actions/documents";

const l = te.builder.list;

export default cmsPage(async ({ searchParams }) => {
  await ensureCoreDocuments(db());
  const [home, pages] = await Promise.all([documentForEditor(db(), { slug: HOME_SLUG }), pagesForEditor(db())]);
  const homeState = {
    id: home!.id,
    isPublic: home!.published !== null,
    changed: home!.published === null || JSON.stringify(home!.published) !== JSON.stringify(home!.draft)
  };
  return (
    <>
      <header className={page.head}>
        <div>
          <h1>{t.cms.pages}</h1>
          <p className="hint">{l.lead}</p>
        </div>
      </header>
      <Notice search={await searchParams} />
      <PageList home={homeState} pages={pages} />
      <form action={createPageAction} className={styles.newPage}>
        <h2>{l.newTitle}</h2>
        <div className={styles.newPageRow}>
          <label>
            {l.newName}
            <span className="hint">{l.newHint}</span>
            <input name="title" required maxLength={200} autoComplete="off" />
          </label>
          <button type="submit" className="primary">
            {l.create}
          </button>
        </div>
      </form>
    </>
  );
});
