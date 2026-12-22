import Link from "next/link";
import { Notice } from "@/components/cms/notice";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { parseContent, listPages, ensureCoreDocuments } from "@/lib/documents/repo";
import type { PageContent } from "@/lib/documents/content";
import { t } from "@/lib/labels";
import { createPageAction } from "../../_actions/documents";

export default cmsPage(async ({ searchParams }) => {
  await ensureCoreDocuments(db());
  const pages = await listPages(db());
  return (
    <>
      <h1>{t.cms.pages}</h1>
      <Notice search={await searchParams} />
      <ul>
        {pages.map((page) => (
          <li key={page.id}>
            <Link href={`/hallinta/sivut/${page.id}`}>
              {page.kind === "home" ? t.site.home : (parseContent(page.kind, page.draft) as PageContent).title || page.slug}
            </Link>
            {page.published_version_id ? "" : ` (${t.cms.notPublishedYet})`}
          </li>
        ))}
      </ul>
      <form action={createPageAction}>
        <label>
          {t.cms.pageTitle} <input name="title" required maxLength={200} />
        </label>{" "}
        <button type="submit">{t.cms.newPage}</button>
      </form>
    </>
  );
});
