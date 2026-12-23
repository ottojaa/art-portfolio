// Pages and the site settings share one machinery: an editable draft, and published versions that are all kept.
import { sql } from "kysely";
import { slugify, uniqueSlug } from "@/lib/artworks/slug";
import type { Db } from "@/lib/db";
import type { DocumentKind } from "@/lib/db/schema";
import { ConflictError } from "@/lib/errors";
import { defaultSettings, emptyPage, pageContent, siteSettings, type PageContent, type SiteSettings } from "./content";
import { starterHome } from "./starter";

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

/**
 * The home page and the settings always exist; they are made on first use, the home page with the starter page in its
 * draft. A home page made before there was a starter gets it too, but only while nobody has touched it: never saved
 * (each save raises the revision), never published, and empty. One she emptied herself stays empty.
 */
export async function ensureCoreDocuments(db: Db) {
  await db
    .insertInto("documents")
    .values([
      { kind: "home", slug: HOME_SLUG, draft: JSON.stringify(starterHome()) },
      { kind: "settings", slug: SETTINGS_SLUG, draft: JSON.stringify(defaultSettings()) }
    ])
    .onConflict((oc) => oc.doNothing())
    .execute();
  await db
    .updateTable("documents")
    .set({ draft: JSON.stringify(starterHome()) })
    .where("kind", "=", "home")
    .where("published_version_id", "is", null)
    .where("draft_revision", "=", 1)
    .where(sql<boolean>`draft -> 'blocks' = '[]'::jsonb`)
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

/** The pages' order in the menu, as she dragged them. */
export async function reorderPages(db: Db, ids: string[]) {
  await db.transaction().execute(async (trx) => {
    for (const [index, id] of ids.entries()) {
      await trx.updateTable("documents").set({ sort_order: index + 1 }).where("id", "=", id).where("kind", "=", "page").execute();
    }
  });
}

/** The look as she is editing it: the settings' draft. For the CMS only. */
export async function draftSettings(db: Db): Promise<SiteSettings> {
  await ensureCoreDocuments(db);
  const row = await db.selectFrom("documents").select("draft").where("slug", "=", SETTINGS_SLUG).executeTakeFirstOrThrow();
  return parseContent("settings", row.draft);
}

/** The menu as it will be: every page not in the bin whose draft is in the menu, in her order. For the CMS only. */
export async function draftMenu(db: Db): Promise<{ id: string; slug: string; title: string }[]> {
  const rows = await listPages(db);
  return rows.flatMap((row) => {
    if (row.kind !== "page") return [];
    const content = parseContent("page", row.draft) as PageContent;
    return content.inMenu ? [{ id: row.id, slug: row.slug, title: content.title || row.slug }] : [];
  });
}

/** A document for its editor: the draft and what is public, every version, and its revision. */
export async function documentForEditor(db: Db, where: { id: string } | { slug: string }) {
  const loaded = await getDocumentForCms(db, where);
  if (!loaded) return undefined;
  const { document, versions } = loaded;
  const live = versions.find((v) => v.id === document.published_version_id);
  return {
    id: document.id,
    kind: document.kind,
    slug: document.slug,
    revision: document.draft_revision,
    deleted: document.deleted_at !== null,
    draft: loaded.draft,
    published: live ? parseContent(document.kind, live.content) : null,
    liveVersionId: document.published_version_id,
    versions: versions.map((v) => ({ id: v.id, number: v.number, published_at: v.published_at, content: parseContent(document.kind, v.content) }))
  };
}

/**
 * Every page outside the bin, in menu order, with its drafted name and menu choice, and whether it is public yet and
 * has changes that are not.
 */
export async function pagesForEditor(db: Db) {
  const rows = await db
    .selectFrom("documents")
    .leftJoin("document_versions", "document_versions.id", "documents.published_version_id")
    .select(["documents.id", "documents.slug", "documents.draft", "document_versions.content as published"])
    .where("documents.kind", "=", "page")
    .where("documents.deleted_at", "is", null)
    .orderBy("documents.sort_order")
    .execute();
  return rows.map((row) => {
    const content = parseContent("page", row.draft) as PageContent;
    const published = row.published === null ? null : (parseContent("page", row.published) as PageContent);
    return {
      id: row.id,
      slug: row.slug,
      title: content.title || row.slug,
      inMenu: content.inMenu,
      isPublic: published !== null,
      changed: published === null || JSON.stringify(published) !== JSON.stringify(content)
    };
  });
}
