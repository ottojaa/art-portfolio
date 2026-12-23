// The live editor's rules that live outside the browser: what Julkaise says it will change, hidden sections, pages
// out of the menu, the menu order, stored pages from before these fields, and moving a section in a list.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Swatches } from "@/components/cms/builder/controls";
import { moveItem } from "@/components/cms/builder/use-sortable";
import { autoSwatch, herWalls } from "@/components/cms/builder/walls";
import { same } from "@/components/cms/editor/same";
import { newBlock } from "@/lib/documents/blocks";
import { blockName, pageChanges, settingsChanges, settingsChangeCount } from "@/lib/documents/changes";
import { pageContent, siteSettings, type PageContent } from "@/lib/documents/content";
import {
  createPage,
  documentForEditor,
  draftMenu,
  ensureCoreDocuments,
  getDocumentForCms,
  pagesForEditor,
  publish,
  reorderPages,
  saveDraft
} from "@/lib/documents/repo";
import { t, te } from "@/lib/labels";
import { publicPageLinks } from "@/lib/public/queries";
import { renderBlockList } from "@/lib/public/render-blocks";
import type { SiteData } from "@/lib/public/types";
import { setupTestEnvironment } from "./helpers";

const c = te.builder.changes;
const text = (title: string, body = "x") => ({ ...newBlock("teksti")!, props: { title, body, quote: "" } });
const page = (blocks: PageContent["blocks"], over: Partial<PageContent> = {}): PageContent => ({ title: "Sivu", inMenu: true, blocks, ...over });
const emptySite: SiteData = { settings: siteSettings.parse({}), works: [], newest: [] };

describe("what Julkaise will change", () => {
  it("says a page is new the first time", () => {
    expect(pageChanges(null, page([]))).toEqual([te.builder.publish.firstTime]);
  });

  it("names added, changed, hidden, shown and removed sections, the order, the name and the menu", () => {
    const a = text("Aamu");
    const b = text("Ilta");
    const gone = text("Pois");
    const before = page([a, b, gone]);
    const after = page([{ ...b, hidden: true }, { ...a, props: { ...a.props, body: "uusi" } }, text("Uusi")], { title: "Toinen", inMenu: false });
    const lines = pageChanges(before, after);
    expect(lines).toContain(c.title("Sivu", "Toinen"));
    expect(lines).toContain(c.inMenu(false));
    expect(lines).toContain(c.hidden(blockName(b)));
    expect(lines).toContain(c.changed(blockName(a)));
    expect(lines).toContain(c.added(blockName(text("Uusi"))));
    expect(lines).toContain(c.removed(blockName(gone)));
    expect(lines).toContain(c.order);
    expect(pageChanges(after, { ...after, blocks: after.blocks.map((x) => ({ ...x, hidden: false })) })).toContain(c.shown(blockName(b)));
  });

  it("says when nothing would change, and keeps a long list short", () => {
    const blocks = [text("A")];
    expect(pageChanges(page(blocks), page(blocks))).toEqual([c.none]);
    const many = Array.from({ length: 12 }, (_, i) => text(`T${i}`));
    const lines = pageChanges(page([]), page(many));
    expect(lines).toHaveLength(8);
    expect(lines.at(-1)).toMatch(/5 muuta/);
  });

  it("names a section by its kind, a hero by its style and others by their heading", () => {
    expect(blockName(text(""))).toBe(te.builder.types.teksti.name);
    expect(blockName(text("Ateljee"))).toBe(`${te.builder.types.teksti.name} ”Ateljee”`);
    const hero = newBlock("hero")!;
    expect(blockName({ ...hero, props: { ...(hero.props as object), style: "panoraama" } })).toBe(`${te.builder.types.hero.name} (${t.blocks.hero.styles.panoraama})`);
  });

  it("lists the look's changed settings against the defaults before the first Julkaise", () => {
    const defaults = siteSettings.parse({});
    const after = { ...defaults, siteName: "Uusi nimi", colourVersion: "valo" as const };
    const lines = settingsChanges(null, after, defaults);
    expect(lines.some((l) => l.includes("Uusi nimi"))).toBe(true);
    expect(lines.some((l) => l.includes(t.settings.colourVersions.valo))).toBe(true);
    expect(settingsChangeCount(null, after, defaults)).toBe(2);
    expect(settingsChangeCount(after, after, defaults)).toBe(0);
  });
});

describe("sections and pages on the site", () => {
  it("leaves hidden sections out of the page", () => {
    const shown = text("Näkyy", "näkyvä teksti");
    const hidden = { ...text("Piilossa", "piilotettu teksti"), hidden: true };
    const list = renderBlockList([shown, hidden], emptySite);
    expect(list.map((x) => x.id)).toEqual([shown.id]);
    const html = renderToStaticMarkup(<>{list.map((x) => x.node)}</>);
    expect(html).toContain("näkyvä teksti");
    expect(html).not.toContain("piilotettu teksti");
  });

  it("reads a page stored before the menu choice as in the menu", () => {
    expect(pageContent.parse({ title: "Vanha", blocks: [] }).inMenu).toBe(true);
    expect(pageContent.parse({ title: "Vanha", blocks: [{ ...text("x"), hidden: undefined }] }).blocks[0]!.hidden).toBeUndefined();
  });

  it("moves an item within a list and keeps it in bounds", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 1, 9)).toEqual(["a", "c", "b"]);
  });
});

describe("pages in the menu", () => {
  let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
  beforeEach(async () => {
    env = await setupTestEnvironment();
    await ensureCoreDocuments(env.db);
  });
  afterEach(async () => {
    await env.teardown();
  });

  async function publishedPage(title: string, inMenu: boolean) {
    const id = await createPage(env.db, title);
    const { document } = (await getDocumentForCms(env.db, { id }))!;
    const revision = await saveDraft(env.db, id, document.draft_revision, page([], { title, inMenu }));
    await publish(env.db, [{ id, revision }], null);
    return id;
  }

  it("leaves a page out of the public menu when she says so, and keeps her order", async () => {
    const a = await publishedPage("Tietoa", true);
    const b = await publishedPage("Piilosivu", false);
    const c2 = await publishedPage("Näyttelyt", true);
    expect((await publicPageLinks(env.db)).map((l) => l.title)).toEqual(["Tietoa", "Näyttelyt"]);
    await reorderPages(env.db, [c2, b, a]);
    expect((await publicPageLinks(env.db)).map((l) => l.title)).toEqual(["Näyttelyt", "Tietoa"]);
    expect((await pagesForEditor(env.db)).map((p) => [p.title, p.inMenu])).toEqual([
      ["Näyttelyt", true],
      ["Piilosivu", false],
      ["Tietoa", true]
    ]);
  });

  it("builds the editor's menu from drafts, and gives the editor the draft, what is public and every version", async () => {
    const id = await publishedPage("Tietoa", true);
    const loaded = (await documentForEditor(env.db, { id }))!;
    await saveDraft(env.db, id, loaded.revision, page([text("Uusi")], { title: "Minusta", inMenu: true }));
    expect((await draftMenu(env.db)).map((m) => m.title)).toEqual(["Minusta"]);
    expect((await publicPageLinks(env.db)).map((l) => l.title)).toEqual(["Tietoa"]);
    const again = (await documentForEditor(env.db, { id }))!;
    expect((again.draft as PageContent).title).toBe("Minusta");
    expect((again.published as PageContent).title).toBe("Tietoa");
    expect(again.versions).toHaveLength(1);
    expect(again.liveVersionId).toBe(again.versions[0]!.id);
  });
});

describe("a draft kept on the device", () => {
  it("counts as the saved one when only the order of its keys differs, as the database returns it", () => {
    const kept = { title: "", inMenu: true, blocks: [{ id: "a", type: "teksti", v: 1, props: { title: "Ateljeesta", body: "" } }] };
    const fromServer = { blocks: [{ v: 1, id: "a", type: "teksti", props: { body: "", title: "Ateljeesta" } }], title: "", inMenu: true };
    expect(same(kept, fromServer)).toBe(true);
    expect(same(kept, { ...fromServer, title: "Toinen" })).toBe(false);
    expect(same({ blocks: ["a", "b"] }, { blocks: ["b", "a"] })).toBe(false);
  });
});

describe("the automatic colour", () => {
  it("is marked the same way whatever value the form keeps for it, and nothing else is", () => {
    for (const value of ["auto", ""]) {
      const html = renderToStaticMarkup(<Swatches label="Seinä" value={value} options={[autoSwatch("#8d4a3b", value), ...herWalls()]} onChange={() => {}} />);
      expect(html.match(/<span[^>]*>A<\/span>/g)).toHaveLength(1);
    }
  });
});
