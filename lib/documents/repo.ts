// Pages and the site settings share one machinery: an editable draft, and published versions that are all kept.
import { sql } from "kysely";
import { slugify, uniqueSlug } from "@/lib/artworks/slug";
import type { Db } from "@/lib/db";
import type { DocumentKind } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import { defaultSettings, emptyPage, pageContent, siteSettings, type PageContent, type SiteSettings } from "./content";

export const HOME_SLUG = "etusivu";
export const SETTINGS_SLUG = "asetukset";
/** Addresses the site itself uses, which a page can't take. */
const RESERVED = new Set(["etusivu", "asetukset", "hallinta", "teokset", "kuvat", "api", "robots-txt", "sitemap-xml", "_next"]);

/** Parses a document's content by its kind; anything that doesn't fit falls back field by field. */
export function parseContent(kind: "settings", value: unknown): SiteSettings;
export function parseContent(kind: DocumentKind, value: unknown): PageContent | SiteSettings;
export function parseContent(kind: DocumentKind, value: unknown) {
  return kind === "settings" ? siteSettings.parse(value ?? {}) : pageContent.parse(value ?? {});
}

/** The home page and the settings always exist; they are made on first use with their defaults. */
export async function ensureCoreDocuments(db: Db) {
  await db
    .insertInto("documents")
    .values([
      { kind: "home", slug: HOME_SLUG, draft: JSON.stringify(emptyPage()) },
      { kind: "settings", slug: SETTINGS_SLUG, draft: JSON.stringify(defaultSettings()) }
    ])
    .onConflict((oc) => oc.doNothing())
    .execute();
}

export async function createPage(db: Db, title: string): Promise<string> {
  const slug = await uniqueSlug(slugify(title), async (candidate) => {
    if (RESERVED.has(candidate)) return true;
    return Boolean(await db.selectFrom("documents").select("id").where("slug", "=", candidate).executeTakeFirst());
  });
  const last = await db.selectFrom("documents").select((eb) => eb.fn.max("sort_order").as("max")).executeTakeFirst();
  const { id } = await db
    .insertInto("documents")
    .values({ kind: "page", slug, sort_order: Number(last?.max ?? 0) + 1, draft: JSON.stringify(emptyPage(title)) })
    .returning("id")
    .executeTakeFirstOrThrow();
  return id;
}

/**
 * Saves a draft. `baseRevision` is the draft revision the editor started from: if another tab saved in between,
 * this throws ConflictError and nothing is overwritten. Returns the new revision.
 */
export async function saveDraft(db: Db, id: string, baseRevision: number, content: unknown): Promise<number> {
  const document = await db.selectFrom("documents").select("kind").where("id", "=", id).executeTakeFirstOrThrow();
  const parsed = parseContent(document.kind, content);
  const row = await db
    .updateTable("documents")
    .set({ draft: JSON.stringify(parsed), draft_revision: sql<number>`draft_revision + 1`, draft_saved_at: new Date() })
    .where("id", "=", id)
    .where("draft_revision", "=", baseRevision)
    .returning("draft_revision")
    .executeTakeFirst();
  if (!row) throw new ConflictError();
  return row.draft_revision;
}

/**
 * Julkaise: makes the drafts public, each as a new kept version. All of them or none: if any draft changed
 * since its editor loaded it, nothing is published.
 */
export async function publish(db: Db, drafts: { id: string; revision: number }[], userId: string | null) {
  await db.transaction().execute(async (trx) => {
    for (const { id, revision } of drafts) {
      const document = await trx
        .selectFrom("documents")
        .select(["draft", "draft_revision"])
        .where("id", "=", id)
        .forUpdate()
        .executeTakeFirstOrThrow();
      if (document.draft_revision !== revision) throw new ConflictError();
      const last = await trx
        .selectFrom("document_versions")
        .select((eb) => eb.fn.max("number").as("max"))
        .where("document_id", "=", id)
        .executeTakeFirst();
      const version = await trx
        .insertInto("document_versions")
        .values({
          document_id: id,
          number: Number(last?.max ?? 0) + 1,
          content: JSON.stringify(document.draft),
          published_by: userId
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      await trx.updateTable("documents").set({ published_version_id: version.id }).where("id", "=", id).execute();
    }
  });
}

/** Brings an earlier published version back into the draft, to look at and publish again. */
export async function restoreVersion(db: Db, id: string, versionId: string, baseRevision: number): Promise<number> {
  const version = await db
    .selectFrom("document_versions")
    .select("content")
    .where("id", "=", versionId)
    .where("document_id", "=", id)
    .executeTakeFirstOrThrow();
  return saveDraft(db, id, baseRevision, version.content);
}

export async function binPage(db: Db, id: string, inBin: boolean) {
  await db
    .updateTable("documents")
    .set({ deleted_at: inBin ? new Date() : null })
    .where("id", "=", id)
    .where("kind", "=", "page")
    .execute();
}

export async function listPages(db: Db, inBin = false) {
  return db
    .selectFrom("documents")
    .select(["id", "kind", "slug", "draft", "published_version_id", "deleted_at"])
    .where("kind", "in", ["home", "page"])
    .where("deleted_at", inBin ? "is not" : "is", null)
    .orderBy(sql`kind = 'home'`, "desc")
    .orderBy("sort_order")
    .execute();
}

export async function getDocumentForCms(db: Db, where: { id: string } | { slug: string }) {
  let query = db.selectFrom("documents").selectAll();
  query = "id" in where ? query.where("id", "=", where.id) : query.where("slug", "=", where.slug);
  const document = await query.executeTakeFirst();
  if (!document) return undefined;
  const versions = await db
    .selectFrom("document_versions")
    .select(["id", "number", "published_at", "content"])
    .where("document_id", "=", document.id)
    .orderBy("number", "desc")
    .execute();
  const published = versions.find((v) => v.id === document.published_version_id);
  return {
    document,
    draft: parseContent(document.kind, document.draft),
    versions,
    hasUnpublishedChanges: !published || JSON.stringify(published.content) !== JSON.stringify(document.draft)
  };
}
