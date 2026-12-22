import Link from "next/link";
import { notFound } from "next/navigation";
import { blockDefinitions } from "@/blocks";
import { Notice } from "@/components/cms/notice";
import { Versions } from "@/components/cms/versions";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { resolveBlock } from "@/lib/documents/blocks";
import type { PageContent } from "@/lib/documents/content";
import { getDocumentForCms } from "@/lib/documents/repo";
import { t } from "@/lib/labels";
import { binPageAction, savePageAction } from "../../../_actions/documents";

// The plain page editor: a form per block. The real page builder (item 4) replaces it.
export default cmsPage(async ({ params, searchParams }) => {
  const { id } = await params;
  const loaded = typeof id === "string" ? await getDocumentForCms(db(), { id }).catch(() => undefined) : undefined;
  if (!loaded || loaded.document.kind === "settings") notFound();
  const { document, versions, hasUnpublishedChanges } = loaded;
  const draft = loaded.draft as PageContent;
  const isHome = document.kind === "home";
  return (
    <>
      <h1>{isHome ? t.site.home : draft.title || document.slug}</h1>
      <Notice search={await searchParams} />
      <p>
        {t.cms.pageSlug}: <Link href={isHome ? "/" : `/${document.slug}`}>{isHome ? "/" : `/${document.slug}`}</Link>
        {hasUnpublishedChanges ? ` · ${t.cms.unpublishedChanges}` : ""}
      </p>
      <form action={savePageAction}>
        <input type="hidden" name="id" value={document.id} />
        <input type="hidden" name="revision" value={document.draft_revision} />
        <p>
          <label>
            {t.cms.pageTitle} <input name="title" defaultValue={draft.title} maxLength={200} />
          </label>
        </p>
        {draft.blocks.map((block) => {
          const resolved = resolveBlock(block);
          return (
            <fieldset key={block.id}>
              <legend>{resolved.ok ? resolved.definition.label : block.type}</legend>
              {resolved.ok ? (
                <>
                  <input type="hidden" name={`${block.id}.present`} value="1" />
                  {resolved.definition.fields.map((field) => {
                    const value = String((resolved.props as Record<string, unknown>)[field.name] ?? "");
                    const name = `${block.id}.${field.name}`;
                    return (
                      <p key={field.name}>
                        <label>
                          {field.label}
                          <br />
                          {field.kind === "textarea" ? (
                            <textarea name={name} defaultValue={value} rows={6} cols={60} />
                          ) : (
                            <input name={name} defaultValue={value} type={field.kind === "number" ? "number" : "text"} />
                          )}
                        </label>
                      </p>
                    );
                  })}
                </>
              ) : (
                <p role="alert" className="alert">{t.cms.blockBroken}</p>
              )}
              <button name="op" value={`up:${block.id}`}>{t.cms.moveUp}</button>
              <button name="op" value={`down:${block.id}`}>{t.cms.moveDown}</button>
              <button name="op" value={`remove:${block.id}`}>{t.cms.removeBlock}</button>
            </fieldset>
          );
        })}
        <p>
          {t.cms.addBlock}:{" "}
          {blockDefinitions.map((definition) => (
            <button key={definition.type} name="op" value={`add:${definition.type}`}>
              + {definition.label}
            </button>
          ))}
        </p>
        <p>
          <button name="op" value="save">{t.cms.save}</button> <button name="op" value="publish">{t.cms.publish}</button>
        </p>
      </form>
      <Versions documentId={document.id} kind={document.kind} revision={document.draft_revision} publishedVersionId={document.published_version_id} versions={versions} />
      {isHome ? null : (
        <form action={binPageAction}>
          <input type="hidden" name="id" value={document.id} />
          <input type="hidden" name="inBin" value="1" />
          <button type="submit">{t.cms.delete}</button>
        </form>
      )}
    </>
  );
});
