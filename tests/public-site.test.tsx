// The public site's own rules: block and settings defaults, blocks drawn from unsaved data, Panoraama's readability
// rule and the all-works page's address.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blockDefinitions } from "@/blocks";
import { heroSchema, HERO_STYLES } from "@/blocks/hero";
import { fitHeader } from "@/components/public/fit-header";
import { siteSettings } from "@/lib/documents/content";
import { estimatedView, readability, readBanner, readNote, type PanoramaSettings } from "@/lib/heroes/readability";
import { PageBlocks } from "@/lib/public/render-blocks";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { parseWorksView, showsWork, worksViewQuery } from "@/lib/public/works-query";

const n = 16;
const map = (lo: number, mid: number, hi: number) => ({ n, lo: Array(n * n).fill(lo), mid: Array(n * n).fill(mid), hi: Array(n * n).fill(hi) });

function card(i: number, over: Partial<PublicArtworkCard> = {}): PublicArtworkCard {
  return {
    id: `id-${i}`,
    slug: `teos-${i}`,
    title: `Teos ${i}`,
    year: 2020 + i,
    widthCm: 60 + i * 10,
    heightCm: 50,
    given: false,
    colours: i % 2 ? ["sininen"] : ["punainen", "keltainen"],
    frame: i === 2 ? "musta" : null,
    frameWidthCm: null,
    glazing: i === 2 ? "lasi" : "ei",
    mat: i === 2,
    matWidthCm: i === 2 ? 5 : null,
    picture: {
      renditionId: `r-${i}`,
      width: 1200,
      height: 1000,
      files: [{ width: 1200, height: 1000, format: "webp", file: "1200.webp", bytes: 1 }],
      lqip: "data:image/webp;base64,AA",
      averageColour: "#556677",
      palette: ["#aa3311", "#223344"],
      luminance: map(10, 40, 70)
    },
    ...over
  };
}

const works = [1, 2, 3, 4, 5, 6].map((i) => card(i));
const site: SiteData = { settings: siteSettings.parse({}), works, newest: [...works].reverse() };
const empty: SiteData = { settings: siteSettings.parse({}), works: [], newest: [] };

describe("settings and block schemas", () => {
  it("default as the design's settings table says", () => {
    expect(siteSettings.parse({})).toMatchObject({
      colourVersion: "huoneet",
      stripe: true,
      colourFilter: true,
      room: { set: "olohuone", props: null, wall: "sivu" },
      allWorksWalls: { huoneet: "auto", valo: "auto", graafinen: "auto" },
      searchVisible: false
    });
    const hero = heroSchema.parse({});
    expect(hero.style).toBe("seina");
    expect(hero.seina).toMatchObject({ works: [], wall: "auto", textSide: "right", light: true });
    expect(hero.lahikuva).toMatchObject({ focus: { x: 30, y: 72 }, duration: 7, wall: "kalkki" });
    expect(hero.ripustus).toMatchObject({ wall: "terra" });
    expect(hero.varikentta).toMatchObject({ colour: "auto", side: "right" });
    expect(hero.vuorottelu).toMatchObject({ interval: 6 });
    expect(hero.panoraama).toMatchObject({ focus: { x: 50, y: 45 }, zoom: 1.6, blur: 3, contrast: 100, opacity: 85, bg: "auto", ink: "auto", height: "keski" });
    // No words are put in her mouth; an empty heading draws the artist's name.
    for (const style of HERO_STYLES) expect(hero[style]).toMatchObject({ eyebrow: "", title: "", text: "" });
  });

  it("keep every style's settings and fall back value by value", () => {
    const hero = heroSchema.parse({
      style: "panoraama",
      lahikuva: { duration: 8, wall: "meri" },
      panoraama: { zoom: 5, blur: 10, bg: "musta", height: "valtava" },
      varikentta: { colour: "#123456" }
    });
    expect(hero.style).toBe("panoraama");
    expect(hero.lahikuva).toMatchObject({ duration: 7, wall: "meri" });
    expect(hero.panoraama).toMatchObject({ zoom: 1.6, blur: 10, bg: "musta", height: "keski" });
    expect(hero.varikentta.colour).toBe("#123456");
    expect(heroSchema.parse({ style: "outo" }).style).toBe("seina");
  });

  it("every block, and a whole page, draws from unsaved data, with works and without (a hero without works is left out)", () => {
    for (const s of [site, empty]) {
      const blocks = blockDefinitions.map((d, i) => ({ id: `b${i}`, type: d.type, v: d.version, props: d.schema.parse({}) }));
      const html = renderToStaticMarkup(<PageBlocks blocks={blocks} site={s} />);
      expect(html.length).toBeGreaterThan(0);
      for (const style of s === empty ? [] : HERO_STYLES) {
        const page = renderToStaticMarkup(<PageBlocks blocks={[{ id: "h", type: "hero", v: 1, props: { style } }]} site={s} />);
        expect(page).toContain(`hero-${style}`);
      }
    }
  });

  it("Seinällä's text is on the right of the painting unless she moves it, also on pages saved before it could move", () => {
    const draw = (seina: unknown) => renderToStaticMarkup(<PageBlocks blocks={[{ id: "h", type: "hero", v: 1, props: { style: "seina", seina } }]} site={site} />);
    expect(draw({})).toContain("text-right");
    // Both of the old choices drew it there.
    expect(draw({ align: "left" })).toContain("text-right");
    expect(draw({ align: "right" })).toContain("text-right");
    expect(draw({ align: "left", textSide: "left" })).toContain("text-left");
  });

  it("gives Graafinen's automatic bands in turn down the page", () => {
    const blocks = ["viimeksi-lisatyt", "kokonaisuus", "viimeksi-lisatyt"].map((type, i) => ({ id: `b${i}`, type, v: 1, props: {} }));
    const html = renderToStaticMarkup(<PageBlocks blocks={blocks} site={site} />);
    const bands = [...html.matchAll(/--band:(#[0-9a-f]{6})/g)].map((m) => m[1]);
    expect(bands).toEqual(["#c4562f", "#1f2a44", "#c9cf5c"]);
  });
});

describe("Panoraama's readability rule", () => {
  const settings: PanoramaSettings = { focus: { x: 50, y: 45 }, zoom: 1.6, blur: 3, contrast: 100, opacity: 85, bg: "auto", ink: "auto" };
  const picture = (luminance: ReturnType<typeof map> | null) => ({ width: 1600, height: 1000, averageColour: "#404040", luminance });
  const wide = { w: 1440, h: 648 };

  it("needs no shade behind light text on a dark, quiet picture", () => {
    const r = readability(settings, picture(map(5, 8, 12)), wide);
    expect(r).toMatchObject({ ink: "light", scrim: 0, ok: true, busy: false });
    expect(readNote(r).level).toBe("good");
  });

  it("shades a busy picture just enough, in the painting's own colour", () => {
    const r = readability(settings, picture(map(0, 50, 100)), wide);
    expect(r.busy).toBe(true);
    expect(r.scrim).toBeGreaterThan(0.02);
    expect(r.scrim).toBeLessThanOrEqual(0.85);
    expect(r.ratio).toBeGreaterThanOrEqual(4.5);
    expect(readNote(r).level).toBe("fixed");
    // Lower opacity over the dark background needs less shade.
    expect(readability({ ...settings, opacity: 30 }, picture(map(0, 50, 100)), wide).scrim).toBeLessThan(r.scrim);
  });

  it("picks dark text on a light picture, and shades heavily when she forces light text on it", () => {
    const light = picture(map(88, 93, 98));
    expect(readability({ ...settings, bg: "valkoinen" }, light, wide).ink).toBe("dark");
    const forced = readability({ ...settings, ink: "light", bg: "valkoinen", opacity: 100 }, light, wide);
    expect(forced).toMatchObject({ ink: "light", forced: true });
    expect(forced.scrim).toBeGreaterThan(0.5);
    expect(readNote({ ...forced, ok: false }).level).toBe("bad");
  });

  it("assumes a busy picture when there is no brightness map, and checks the header separately", () => {
    expect(readability(settings, picture(null), wide).busy).toBe(true);
    const banner = readBanner(settings, picture(map(0, 50, 100)), wide, 76);
    expect(banner.header.ratio).toBeGreaterThan(0);
    expect(estimatedView("keski", { w: 1440, h: 900 })).toEqual({ w: 1440, h: 648 });
    expect(estimatedView("matala", { w: 390, h: 600 }).h).toBe(420);
  });
});

describe("the all-works address", () => {
  it("reads colours and the view, ignoring what it doesn't know", () => {
    expect(parseWorksView(new URLSearchParams("vari=sininen,punainen,outo&nakyma=tasa"))).toEqual({ colours: ["punainen", "sininen"], even: true });
    expect(parseWorksView({ vari: ["Sininen"], nakyma: "jotain" })).toEqual({ colours: ["sininen"], even: false });
    expect(parseWorksView({})).toEqual({ colours: [], even: false });
  });

  it("writes the same view back, and nothing for the plain one", () => {
    expect(worksViewQuery({ colours: ["punainen", "vihreä"], even: true })).toBe("?vari=punainen,vihre%C3%A4&nakyma=tasa");
    expect(parseWorksView(new URLSearchParams(worksViewQuery({ colours: ["vihreä"], even: false }).slice(1)))).toEqual({ colours: ["vihreä"], even: false });
    expect(worksViewQuery({ colours: [], even: false })).toBe("");
  });

  it("shows a work that has any of the picked colours", () => {
    expect(showsWork(["sininen"], [])).toBe(true);
    expect(showsWork(["sininen"], ["punainen", "sininen"])).toBe(true);
    expect(showsWork(["sininen"], ["punainen"])).toBe(false);
  });
});

describe("the header's fit", () => {
  // The layout puts the function's source in the page, so it is run here from its source too.
  const fit = new Function("getComputedStyle", `return (${fitHeader.toString()})`)(() => ({ paddingLeft: "20px", paddingRight: "20px", columnGap: "28px" })) as (head: unknown) => void;
  const menuShown = (width: number, ...parts: number[]) => {
    const attributes = new Set(["data-menu"]);
    fit({
      clientWidth: width,
      querySelectorAll: () => parts.map((w) => ({ getBoundingClientRect: () => ({ width: w }) })),
      setAttribute: (name: string) => attributes.add(name),
      removeAttribute: (name: string) => attributes.delete(name)
    });
    return attributes.has("data-menu");
  };

  it("keeps the whole menu while it and the name fit with room between them, else asks for the button", () => {
    expect(menuShown(390, 137, 138)).toBe(false);
    expect(menuShown(390, 184, 138)).toBe(false);
    expect(menuShown(390, 185, 138)).toBe(true);
    expect(menuShown(320, 137, 138)).toBe(true);
  });
});
