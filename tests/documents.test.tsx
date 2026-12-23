import { promises as fs } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { blockDefinitions } from "@/blocks";
import { defineBlock, type BlockDefinition } from "@/blocks/define";
import { newBlock, resolveBlock } from "@/lib/documents/blocks";
import { pageContent, siteSettings } from "@/lib/documents/content";
import {
  binPage,
  createPage,
  ensureCoreDocuments,
  getDocumentForCms,
  HOME_SLUG,
  listPages,
  publish,
  restoreVersion,
  saveDraft,
  SETTINGS_SLUG
} from "@/lib/documents/repo";
import { starterHome } from "@/lib/documents/starter";
import { ConflictError } from "@/lib/errors";
import { publicHomeContent, publicPageContent, publicPageLinks, publicSettings } from "@/lib/public/queries";
import { renderBlocks } from "@/lib/public/render-blocks";
import type { SiteData } from "@/lib/public/types";
import { setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
  await ensureCoreDocuments(env.db);
});
afterEach(async () => {
  await env.teardown();
});

const home = async () => (await getDocumentForCms(env.db, { slug: HOME_SLUG }))!;
const textBlock = (body: string) => ({ ...newBlock("teksti")!, props: { title: "", body } });
const emptySite: SiteData = { settings: siteSettings.parse({}), works: [], newest: [] };

describe("drafts and publishing", () => {
  it("keeps edits as a draft until Julkaise, and keeps every published version", async () => {
    const { document } = await home();
    expect(await publicHomeContent(env.db)).toEqual(starterHome());

    const r2 = await saveDraft(env.db, document.id, document.draft_revision, { title: "Eka", blocks: [textBlock("yksi")] });
    expect(await publicHomeContent(env.db)).toEqual(starterHome());
    await publish(env.db, [{ id: document.id, revision: r2 }], null);
    expect((await publicHomeContent(env.db))?.title).toBe("Eka");

    const r3 = await saveDraft(env.db, document.id, r2, { title: "Toka", blocks: [] });
    expect((await publicHomeContent(env.db))?.title).toBe("Eka");
    expect((await home()).hasUnpublishedChanges).toBe(true);
    await publish(env.db, [{ id: document.id, revision: r3 }], null);
    expect((await publicHomeContent(env.db))?.title).toBe("Toka");

    const { versions } = await home();
    expect(versions.map((v) => v.number)).toEqual([2, 1]);
    const r4 = await restoreVersion(env.db, document.id, versions[1]!.id, r3);
    expect(((await home()).draft as { title: string }).title).toBe("Eka");
    expect((await publicHomeContent(env.db))?.title).toBe("Toka");
    await publish(env.db, [{ id: document.id, revision: r4 }], null);
    expect((await publicHomeContent(env.db))?.title).toBe("Eka");
    expect((await home()).versions).toHaveLength(3);
  });

  it("refuses a save from a second tab that loaded an older draft", async () => {
    const { document } = await home();
    const tabA = document.draft_revision;
    const tabB = document.draft_revision;
    await saveDraft(env.db, document.id, tabA, { title: "A", blocks: [] });
    await expect(saveDraft(env.db, document.id, tabB, { title: "B", blocks: [] })).rejects.toBeInstanceOf(ConflictError);
    expect(((await home()).draft as { title: string }).title).toBe("A");
  });

  it("publishes all or nothing", async () => {
    const page = await home();
    const settings = (await getDocumentForCms(env.db, { slug: SETTINGS_SLUG }))!;
    const r = await saveDraft(env.db, page.document.id, page.document.draft_revision, { title: "Uusi", blocks: [] });
    // The settings draft changed after this editor loaded it: nothing at all is published.
    await saveDraft(env.db, settings.document.id, settings.document.draft_revision, { ...settings.draft, siteName: "Toinen" });
    await expect(
      publish(env.db, [{ id: page.document.id, revision: r }, { id: settings.document.id, revision: settings.document.draft_revision }], null)
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await publicHomeContent(env.db)).toEqual(starterHome());
    expect((await publicSettings(env.db)).siteName).toBe("Elämän värit");
  });

  it("gives text pages addresses from their titles, never the site's own", async () => {
    const id = await createPage(env.db, "Hallinta");
    const loaded = (await getDocumentForCms(env.db, { id }))!;
    expect(loaded.document.slug).toBe("hallinta-2");
    const about = await createPage(env.db, "Tietoa ateljeesta");
    const doc = (await getDocumentForCms(env.db, { id: about }))!;
    expect(doc.document.slug).toBe("tietoa-ateljeesta");
    const r = await saveDraft(env.db, about, doc.document.draft_revision, { title: "Tietoa ateljeesta", blocks: [textBlock("x")] });
    await publish(env.db, [{ id: about, revision: r }], null);
    expect((await publicPageContent(env.db, "tietoa-ateljeesta"))?.blocks).toHaveLength(1);
    expect(await publicPageContent(env.db, SETTINGS_SLUG)).toBeUndefined();
  });

  it("go to the bin and come back with their content and versions; the home page never goes", async () => {
    const id = await createPage(env.db, "Taiteilijasta");
    const doc = (await getDocumentForCms(env.db, { id }))!;
    const r = await saveDraft(env.db, id, doc.document.draft_revision, { title: "Taiteilijasta", blocks: [textBlock("Hei.")] });
    await publish(env.db, [{ id, revision: r }], null);

    await binPage(env.db, id, true);
    expect((await listPages(env.db)).map((p) => p.id)).not.toContain(id);
    expect((await listPages(env.db, true)).map((p) => p.id)).toEqual([id]);
    expect(await publicPageContent(env.db, "taiteilijasta")).toBeUndefined();
    expect(await publicPageLinks(env.db)).toEqual([]);

    await binPage(env.db, id, false);
    expect((await publicPageContent(env.db, "taiteilijasta"))?.blocks).toHaveLength(1);
    expect((await getDocumentForCms(env.db, { id }))!.versions).toHaveLength(1);

    await binPage(env.db, (await home()).document.id, true);
    expect((await home()).document.deleted_at).toBeNull();
  });
});

describe("site settings", () => {
  it("start from defaults and fall back field by field when a stored value no longer fits", () => {
    expect(siteSettings.parse({})).toEqual({
      siteName: "Elämän värit",
      artist: "Taiteilijan nimi",
      colourVersion: "huoneet",
      stripe: true,
      colourFilter: true,
      room: { set: "olohuone", props: null, wall: "sivu" },
      allWorksWalls: { huoneet: "auto", valo: "auto", graafinen: "auto" },
      searchVisible: false
    });
    const odd = siteSettings.parse({ siteName: "Oma nimi", colourVersion: "neon", stripe: "yes", room: { set: "tv", wall: 5 }, allWorksWalls: { valo: "meri", graafinen: "kalkki" } });
    expect(odd.siteName).toBe("Oma nimi");
    expect(odd.colourVersion).toBe("huoneet");
    expect(odd.stripe).toBe(true);
    expect(odd.room).toEqual({ set: "tv", props: null, wall: "sivu" });
    expect(odd.allWorksWalls).toEqual({ huoneet: "auto", valo: "meri", graafinen: "auto" });
  });
});

describe("blocks", () => {
  it("are all registered: every file in blocks/ is in the list", async () => {
    const files = (await fs.readdir(path.join(process.cwd(), "blocks"))).filter((f) => !["index.ts", "define.ts"].includes(f));
    const types = blockDefinitions.map((d) => d.type);
    expect(new Set(types).size).toBe(types.length);
    expect(files.map((f) => f.replace(/\.tsx?$/, "")).sort()).toEqual([...types].sort());
    for (const definition of blockDefinitions) {
      const defaults = definition.schema.parse({}) as Record<string, unknown>;
      for (const field of definition.fields) expect(defaults).toHaveProperty(field.name);
      expect(definition.version).toBeGreaterThanOrEqual(1);
    }
  });

  it("a page with a broken block still renders the rest", async () => {
    const exploding = defineBlock({
      type: "testi-rikki",
      version: 1,
      label: "Rikki",
      schema: z.object({}),
      fields: [],
      Render: () => {
        throw new Error("boom");
      }
    }) as BlockDefinition;
    blockDefinitions.push(exploding);
    try {
      const stored = pageContent.parse({
        title: "Sivu",
        blocks: [
          textBlock("ensimmäinen"),
          { id: "x1", type: "ei-ole-olemassa", v: 1, props: {} },
          { id: "x2", type: "teksti", v: 1, props: { title: 42, body: ["not text"] } },
          { id: "x3", type: "teksti", v: 99, props: {} },
          { id: "x4", type: "testi-rikki", v: 1, props: {} },
          "not even an object",
          textBlock("viimeinen")
        ]
      });
      expect(stored.blocks).toHaveLength(6);
      expect(resolveBlock(stored.blocks[1]!)).toMatchObject({ ok: false, reason: "unknown-type" });
      expect(resolveBlock(stored.blocks[2]!)).toMatchObject({ ok: false, reason: "invalid" });
      expect(resolveBlock(stored.blocks[3]!)).toMatchObject({ ok: false, reason: "newer-version" });
      const html = renderToStaticMarkup(<>{renderBlocks(stored.blocks, emptySite)}</>);
      expect(html).toContain("ensimmäinen");
      expect(html).toContain("viimeinen");
    } finally {
      blockDefinitions.splice(blockDefinitions.indexOf(exploding), 1);
    }
  });

  it("upgrades a block stored at an older version", () => {
    const upgraded = defineBlock({
      type: "testi-versio",
      version: 2,
      label: "Versio",
      schema: z.object({ heading: z.string().default("") }),
      upgrade: (props) => ({ heading: (props as { title?: string }).title ?? "" }),
      fields: [],
      Render: () => null
    }) as BlockDefinition;
    blockDefinitions.push(upgraded);
    try {
      expect(resolveBlock({ id: "a", type: "testi-versio", v: 1, props: { title: "Vanha" } })).toMatchObject({
        ok: true,
        props: { heading: "Vanha" }
      });
    } finally {
      blockDefinitions.splice(blockDefinitions.indexOf(upgraded), 1);
    }
  });

  it("fills a new block from its schema's defaults", () => {
    expect(newBlock("viimeksi-lisatyt")).toMatchObject({ type: "viimeksi-lisatyt", v: 1, props: { title: "Viimeksi lisätyt", count: 6 } });
    expect(newBlock("ei-ole")).toBeUndefined();
  });
});
