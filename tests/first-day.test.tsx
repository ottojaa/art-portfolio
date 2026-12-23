// A new site's first day: the starter home page and who gets it, how the page holds with few works, the wall before the
// first painting, and the CMS's first steps.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recentScale } from "@/blocks/viimeksi-lisatyt";
import { HomeView } from "@/components/site/page-views";
import { setArtworkStatus, binArtwork } from "@/lib/artworks/repo";
import { newBlock, resolveBlock } from "@/lib/documents/blocks";
import { emptyPage, openingName, siteSettings, type PageContent, type StoredBlock } from "@/lib/documents/content";
import { ensureCoreDocuments, getDocumentForCms, HOME_SLUG, publish, saveDraft, SETTINGS_SLUG } from "@/lib/documents/repo";
import { starterHome } from "@/lib/documents/starter";
import { closeFirstSteps, firstSteps } from "@/lib/first-steps";
import { publicHomeContent } from "@/lib/public/queries";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { makeArtwork, makeUser, setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
});
afterEach(async () => {
  await env.teardown();
});

const load = async (slug = HOME_SLUG) => (await getDocumentForCms(env.db, { slug }))!;
const save = async (content: unknown, slug = HOME_SLUG) => {
  const { document } = await load(slug);
  return { id: document.id, revision: await saveDraft(env.db, document.id, document.draft_revision, content) };
};
const saveAndPublish = async (content: unknown, slug = HOME_SLUG) => publish(env.db, [await save(content, slug)], null);
const oneText = { ...emptyPage(), blocks: [{ ...newBlock("teksti")!, props: { title: "Hei", body: "" } }] };

/** The home page as a site made before the starter existed has it. */
const oldEmptyHome = () =>
  env.db.insertInto("documents").values({ kind: "home", slug: HOME_SLUG, draft: JSON.stringify(emptyPage()) }).execute();

describe("the starter home page", () => {
  it("is made of sections the page builder knows, and is in a new site's draft", async () => {
    for (const block of starterHome().blocks) expect(resolveBlock(block).ok).toBe(true);
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(starterHome());
    expect((await load()).document.published_version_id).toBeNull();
  });

  it("replaces an old empty draft nobody has touched, once, without counting as an edit", async () => {
    await oldEmptyHome();
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(starterHome());
    expect((await load()).document.draft_revision).toBe(1);
  });

  it("never replaces what she has edited, emptied or published", async () => {
    await oldEmptyHome();
    await save(oneText);
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(oneText);

    await save(emptyPage()); // emptied on purpose, not published
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(emptyPage());

    await saveAndPublish(emptyPage());
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(emptyPage());
  });

  it("leaves a published but never edited page alone", async () => {
    await oldEmptyHome();
    const { document } = await load();
    await publish(env.db, [{ id: document.id, revision: 1 }], null);
    await ensureCoreDocuments(env.db);
    expect((await load()).draft).toEqual(emptyPage());
    expect((await publicHomeContent(env.db)).blocks).toEqual([]);
  });

  it("is what visitors see until her first Julkaise, and never after it", async () => {
    expect(await publicHomeContent(env.db)).toEqual(starterHome()); // even before the documents exist
    await ensureCoreDocuments(env.db);
    await save(oneText);
    expect(await publicHomeContent(env.db)).toEqual(starterHome()); // her draft stays hers
    await saveAndPublish(oneText);
    expect(await publicHomeContent(env.db)).toEqual(oneText);
    await saveAndPublish(emptyPage());
    expect(await publicHomeContent(env.db)).toEqual(emptyPage());
  });
});

const card = (i: number, over: Partial<PublicArtworkCard> = {}): PublicArtworkCard => ({
  id: `id-${i}`,
  slug: `teos-${i}`,
  title: `Teos ${i}`,
  year: 2020,
  widthCm: 120,
  heightCm: 80,
  given: false,
  colours: ["sininen"],
  frame: null,
  frameWidthCm: null,
  glazing: "ei",
  mat: false,
  matWidthCm: null,
  picture: {
    renditionId: `r-${i}`,
    width: 1200,
    height: 800,
    files: [{ width: 1200, height: 800, format: "webp", file: "1200.webp", bytes: 1 }],
    lqip: "data:image/webp;base64,AA",
    averageColour: "#556677",
    palette: ["#aa3311", "#223344"],
    luminance: { n: 1, lo: [1], mid: [2], hi: [3] }
  },
  ...over
});
/** A site with `n` works, the highest number the newest. */
const siteOf = (n: number, settings = {}): SiteData => {
  const works = Array.from({ length: n }, (_, i) => card(i + 1));
  return { settings: siteSettings.parse(settings), works, newest: [...works].reverse() };
};
const draw = (site: SiteData, content: PageContent = starterHome()) => renderToStaticMarkup(<HomeView content={content} site={site} />);
const times = (html: string, i: number) => html.split(`/kuvat/r-${i}/1200.webp"`).length - 1;
const has = (html: string) => ({ hero: html.includes("hero-seina"), recent: html.includes("b-recent"), strip: html.includes("b-all") });

describe("the starter with few works", () => {
  it("closes up: one work is the hero alone, two and three hang once each, and the strip waits for more", () => {
    expect(has(draw(siteOf(1)))).toEqual({ hero: true, recent: false, strip: false });
    expect(has(draw(siteOf(2)))).toEqual({ hero: true, recent: true, strip: false });
    expect(has(draw(siteOf(3)))).toEqual({ hero: true, recent: true, strip: false });
    expect(has(draw(siteOf(8)))).toEqual({ hero: true, recent: true, strip: true });
  });

  it("never shows a work more than twice, and the newest is in the hero", () => {
    for (const n of [1, 2, 3, 4, 8, 20]) {
      const html = draw(siteOf(n));
      const pictures = html.split("<picture").slice(1);
      expect(pictures[0]).toContain(`/kuvat/r-${n}/`);
      for (let i = 1; i <= n; i++) {
        const shown = pictures.filter((p) => p.includes(`/kuvat/r-${i}/`)).length;
        expect(shown).toBeLessThanOrEqual(2);
        if (n < 4) expect(shown).toBe(1);
      }
      expect(times(html, n)).toBeGreaterThan(0);
    }
  });

  it("opens with the artist's name, or the site's until there is one, and never with the placeholder", () => {
    expect(draw(siteOf(1))).toContain("<h1>Elämän värit</h1>");
    expect(draw(siteOf(1, { siteName: "Värejä", artist: "Aino Esimerkki" }))).toContain("<h1>Aino Esimerkki</h1>");
    expect(openingName(siteSettings.parse({ siteName: "Värejä", artist: "" }))).toBe("Värejä");
    for (const n of [0, 1, 8]) expect(draw(siteOf(n))).not.toContain("Taiteilijan nimi");
  });

  it("takes a work with a picture for the hero, even when a newer one has none yet", () => {
    const site = siteOf(2);
    site.newest[0] = { ...site.newest[0]!, picture: null };
    const html = draw(site);
    expect(html.indexOf("/teokset/teos-1")).toBeLessThan(html.indexOf("b-recent"));
    expect(html.indexOf("/teokset/teos-2")).toBeGreaterThan(html.indexOf("b-recent"));
  });

  it("hangs a short row larger, and a full one at the usual scale", () => {
    const works = (n: number, over = {}) => Array.from({ length: n }, (_, i) => card(i, over));
    expect(recentScale(works(6))).toEqual({ desktop: 2.3, phone: 1.45 });
    expect(recentScale(works(1)).desktop).toBeGreaterThan(4);
    expect(recentScale(works(1)).phone * 120).toBeLessThanOrEqual(350);
    expect(recentScale(works(1, { widthCm: 80, heightCm: 200 })).desktop * 200).toBeLessThanOrEqual(460);
    expect(recentScale(works(2, { widthCm: 250 })).desktop).toBe(2.3);
  });

  it("a section of hers on its own still shows, however few the works", () => {
    const strip: PageContent = { ...emptyPage(), blocks: [{ id: "s", type: "kaikki-teokset", v: 1, props: {} }] };
    expect(has(draw(siteOf(1), strip)).strip).toBe(true);
    const recent: PageContent = { ...emptyPage(), blocks: [{ id: "r", type: "viimeksi-lisatyt", v: 1, props: {} }] };
    expect(has(draw(siteOf(1), recent)).recent).toBe(true);
  });
});

describe("before the first painting", () => {
  it("the page is an opening wall, whichever sections it will have", () => {
    const html = draw(siteOf(0));
    expect(html).toContain("hero-opening");
    expect(html).toContain("Näyttelyä ripustetaan.");
    expect(html).not.toContain("0 teosta");
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("but her own words show, and a page she has emptied stays empty", () => {
    const words = draw(siteOf(0), { ...oneText, blocks: [...starterHome().blocks, ...(oneText.blocks as StoredBlock[])] });
    expect(words).toContain("Hei");
    expect(words).not.toContain("hero-opening");
    expect(draw(siteOf(0), emptyPage())).not.toContain("hero-opening");
  });
});

describe("the first steps", () => {
  const settings = (over = {}) => ({ ...siteSettings.parse({}), ...over });

  it("tick one by one as each thing goes public, and say what waits for Julkaise", async () => {
    const { id: user } = await makeUser(env.db);
    const { id: homeId } = await firstSteps(env.db, user).then((s) => s!.home);
    expect(await firstSteps(env.db, user)).toEqual({
      painting: { done: false, draft: null },
      name: { done: false, waiting: false },
      home: { id: homeId, done: false, waiting: false }
    });

    const work = await makeArtwork(env.db, { title: "Aamu" });
    expect((await firstSteps(env.db, user))!.painting).toEqual({ done: false, draft: { id: work, title: "Aamu" } });
    await setArtworkStatus(env.db, work, "published");
    expect((await firstSteps(env.db, user))!.painting).toEqual({ done: true, draft: null });

    await save(settings({ siteName: "Värejä" }), SETTINGS_SLUG);
    expect((await firstSteps(env.db, user))!.name).toEqual({ done: false, waiting: true });
    await saveAndPublish(settings({ siteName: "Värejä" }), SETTINGS_SLUG);
    expect((await firstSteps(env.db, user))!.name.done).toBe(true);

    await save(oneText);
    expect((await firstSteps(env.db, user))!.home).toMatchObject({ done: false, waiting: true });
    await saveAndPublish(oneText);
    expect(await firstSteps(env.db, user)).toBeNull();

    // For good: the only painting going to the bin doesn't bring them back.
    await binArtwork(env.db, work, true);
    expect(await firstSteps(env.db, user)).toBeNull();
  });

  it("the look published under the placeholder names is not a name", async () => {
    const { id: user } = await makeUser(env.db);
    await ensureCoreDocuments(env.db);
    await saveAndPublish(settings({ colourVersion: "valo" }), SETTINGS_SLUG);
    expect((await firstSteps(env.db, user))!.name).toEqual({ done: false, waiting: false });
  });

  it("stay closed once closed, for that account only", async () => {
    const [her, him] = [await makeUser(env.db), await makeUser(env.db, "toinen")];
    await closeFirstSteps(env.db, her.id);
    expect(await firstSteps(env.db, her.id)).toBeNull();
    expect(await firstSteps(env.db, him.id)).not.toBeNull();
  });
});
