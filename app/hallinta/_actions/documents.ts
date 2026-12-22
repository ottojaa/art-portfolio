"use server";

// The page editor's and the look's actions. Each checks the session (cmsAction) and answers with a plain result
// that the editors turn into words; another window having saved first is an answer, not an error.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { binPage, createPage, publish, reorderPages, saveDraft } from "@/lib/documents/repo";
import { ConflictError } from "@/lib/errors";
import { t } from "@/lib/labels";

export type DocumentResult = { ok: true; revision?: number } | { ok: false; problem: "conflict" };

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

function refused(error: unknown): DocumentResult {
  if (error instanceof ConflictError) return { ok: false, problem: "conflict" };
  throw error;
}

const refresh = () => revalidatePath("/hallinta", "layout");

export const createPageAction = cmsAction(async (_session, form: FormData) => {
  const id = await createPage(db(), field(form, "title").trim() || t.cms.newPageTitle);
  refresh();
  redirect(`/hallinta/sivut/${id}`);
});

/**
 * Autosave of a page or the look. `revision` is what the editor started from; `force` keeps this window's version
 * over another's (she chose so, in plain words, after a conflict).
 */
export const saveDocumentAction = cmsAction(
  async (_session, id: string, revision: number, content: unknown, force = false): Promise<DocumentResult> => {
    try {
      let base = revision;
      if (force) base = (await db().selectFrom("documents").select("draft_revision").where("id", "=", id).executeTakeFirstOrThrow()).draft_revision;
      const next = await saveDraft(db(), id, base, content);
      refresh();
      return { ok: true, revision: next };
    } catch (error) {
      return refused(error);
    }
  }
);

/** Julkaise: these drafts, as their editor last saved them, all or none. */
export const publishDocumentsAction = cmsAction(async (session, drafts: { id: string; revision: number }[]): Promise<DocumentResult> => {
  try {
    await publish(db(), drafts.map((d) => ({ id: String(d.id), revision: Number(d.revision) })), session.userId);
    refresh();
    return { ok: true };
  } catch (error) {
    return refused(error);
  }
});

/** The order of the pages in the menu. Like the order of works, it applies at once. */
export const reorderPagesAction = cmsAction(async (_session, ids: string[]): Promise<DocumentResult> => {
  await reorderPages(db(), ids.map(String));
  refresh();
  return { ok: true };
});

export const binPageAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binPage(db(), field(form, "id"), inBin);
  refresh();
  redirect(inBin ? "/hallinta/sivut?viesti=roskakoriin" : "/hallinta/roskakori?viesti=palautettu");
});
