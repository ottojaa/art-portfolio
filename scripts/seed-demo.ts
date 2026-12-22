// `pnpm seed:demo <folder> [json]`: fills an empty database with demo content, through the real photo pipeline.
// The JSON (default <folder>/demo.json) lists the artworks with their picture files in <folder>, the home page's
// blocks, text pages and settings. Refuses in production and on a database that already has content.
// An artwork may have a `ref`; a block names it as "@ref" (in a list of works, say), and gets its id. An `addedAt`
// date becomes its publishing date, and the works are then put newest first.
import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { artworkInput } from "../lib/artworks/input";
import { createArtwork, setArtworkStatus } from "../lib/artworks/repo";
import { newBlock } from "../lib/documents/blocks";
import { defaultSettings } from "../lib/documents/content";
import { createPage, ensureCoreDocuments, getDocumentForCms, HOME_SLUG, publish, saveDraft, SETTINGS_SLUG } from "../lib/documents/repo";
import type { Db } from "../lib/db";
import { addPhoto } from "../lib/photos/pipeline";
import { openScriptDatabase } from "./database";

const block = z.object({ type: z.string(), props: z.record(z.string(), z.unknown()).default({}) });
const page = z.object({ title: z.string(), blocks: z.array(block).default([]) });
const demo = z.object({
  settings: z.record(z.string(), z.unknown()).default({}),
  home: page.default({ title: "", blocks: [] }),
  pages: z.array(page).default([]),
  artworks: z.array(
    z.looseObject({
      file: z.string(),
      ref: z.string().optional(),
      addedAt: z.iso.date().optional(),
      status: z.enum(["draft", "published", "hidden"]).default("published")
    })
  )
});

/** Replaces every "@ref" string, however deep in the props, with that artwork's id. */
function resolveRefs(value: unknown, ids: Map<string, string>): unknown {
  if (typeof value === "string" && value.startsWith("@")) {
    const id = ids.get(value.slice(1));
    if (!id) throw new Error(`A block names "${value}", but no artwork has that ref.`);
    return id;
  }
  if (Array.isArray(value)) return value.map((v) => resolveRefs(v, ids));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveRefs(v, ids)]));
  return value;
}

function toBlocks(blocks: z.infer<typeof block>[], ids: Map<string, string>) {
  return blocks.map((b) => {
    const made = newBlock(b.type);
    if (!made) throw new Error(`Unknown block type "${b.type}".`);
    return { ...made, props: { ...(made.props as object), ...(resolveRefs(b.props, ids) as object) } };
  });
}

async function saveAndPublish(db: Db, slug: string, content: unknown) {
  const loaded = (await getDocumentForCms(db, { slug }))!;
  const revision = await saveDraft(db, loaded.document.id, loaded.document.draft_revision, content);
  await publish(db, [{ id: loaded.document.id, revision }], null);
}

async function main() {
  const [folderArg, jsonArg] = process.argv.slice(2);
  if (process.env.NODE_ENV === "production") throw new Error("seed:demo refuses to run in production.");
  if (!folderArg) throw new Error("Usage: pnpm seed:demo <folder of pictures> [demo.json]");
  const folder = path.resolve(folderArg);
  const data = demo.parse(JSON.parse(await fs.readFile(path.resolve(jsonArg ?? path.join(folder, "demo.json")), "utf8")));
  // Check everything that can be checked before writing anything: a half-seeded database refuses the next run.
  const inputs = data.artworks.map((entry) => artworkInput.parse(entry));
  const missing: string[] = [];
  for (const entry of data.artworks) {
    await fs.access(path.join(folder, entry.file)).catch(() => missing.push(entry.file));
  }
  if (missing.length) throw new Error(`These pictures are not in ${folder}: ${missing.join(", ")}`);
  const refs = new Map(data.artworks.flatMap((a) => (a.ref ? [[a.ref, a.ref] as const] : [])));
  for (const p of [data.home, ...data.pages]) toBlocks(p.blocks, refs); // every "@ref" names an artwork

  const { db, where, close } = await openScriptDatabase();
  try {
    const artworks = await db.selectFrom("artworks").select("id").limit(1).execute();
    const published = await db.selectFrom("document_versions").select("id").limit(1).execute();
    if (artworks.length || published.length) throw new Error(`The database (${where}) is not empty; seed:demo only fills an empty one.`);
    console.log(`Seeding ${where} from ${folder}`);
    await ensureCoreDocuments(db);

    const ids = new Map<string, string>();
    const added: { id: string; at: string; published: boolean }[] = [];
    for (const [index, entry] of data.artworks.entries()) {
      const input = inputs[index]!;
      const id = await createArtwork(db, input);
      if (entry.ref) ids.set(entry.ref, id);
      if (entry.addedAt) added.push({ id, at: entry.addedAt, published: entry.status !== "draft" });
      const bytes = await fs.readFile(path.join(folder, entry.file));
      const { warnings } = await addPhoto(db, { artworkId: id, bytes, filename: entry.file, corners: null });
      if (entry.status !== "draft") await setArtworkStatus(db, id, entry.status);
      console.log(`${index + 1}/${data.artworks.length} ${input.title}${warnings.length ? ` (${warnings.join(", ")})` : ""}`);
    }

    // Dated works: published on their date, and newest first in her order.
    added.sort((a, b) => b.at.localeCompare(a.at));
    for (const [rank, work] of added.entries()) {
      await db
        .updateTable("artworks")
        .set({ sort_order: rank, ...(work.published ? { published_at: new Date(`${work.at}T12:00:00Z`) } : {}) })
        .where("id", "=", work.id)
        .execute();
    }

    await saveAndPublish(db, HOME_SLUG, { title: data.home.title, blocks: toBlocks(data.home.blocks, ids) });
    for (const p of data.pages) {
      const id = await createPage(db, p.title);
      const loaded = (await getDocumentForCms(db, { id }))!;
      await saveAndPublish(db, loaded.document.slug, { title: p.title, blocks: toBlocks(p.blocks, ids) });
    }
    await saveAndPublish(db, SETTINGS_SLUG, { ...defaultSettings(), ...data.settings });
    console.log("Done.");
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
