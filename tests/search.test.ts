import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ensureCoreDocuments, getDocumentForCms, publish, saveDraft, SETTINGS_SLUG } from "@/lib/documents/repo";
import { forgetSearchVisibility } from "@/lib/search-visibility";
import { proxy } from "@/proxy";
import { GET as robots } from "@/app/robots.txt/route";
import { GET as sitemap } from "@/app/sitemap.xml/route";
import { setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
  await ensureCoreDocuments(env.db);
  forgetSearchVisibility();
});
afterEach(async () => {
  await env.teardown();
});

const context = { params: Promise.resolve({}) };
const headerFor = async (url: string) => (await proxy(new NextRequest(url))).headers.get("x-robots-tag");

async function setVisible(visible: boolean) {
  const loaded = (await getDocumentForCms(env.db, { slug: SETTINGS_SLUG }))!;
  const revision = await saveDraft(env.db, loaded.document.id, loaded.document.draft_revision, { ...loaded.draft, searchVisible: visible });
  await publish(env.db, [{ id: loaded.document.id, revision }], null);
  forgetSearchVisibility();
}

describe("search engines", () => {
  it("are told noindex on every response until the setting is turned on, and get no sitemap", async () => {
    for (const url of ["http://localhost/", "http://localhost/teokset/x", "http://localhost/kuvat/a/480.webp", "http://localhost/_next/static/x.js"]) {
      expect(await headerFor(url)).toBe("noindex, nofollow");
    }
    expect((await sitemap(new Request("http://localhost/sitemap.xml"), context)).status).toBe(404);
    const text = await (await robots(new Request("http://localhost/robots.txt"), context)).text();
    expect(text).not.toMatch(/Disallow/);
    expect(text).not.toMatch(/Sitemap/);
  });

  it("may index the site once she turns it on, but never the CMS", async () => {
    await setVisible(true);
    expect(await headerFor("http://localhost/")).toBeNull();
    expect(await headerFor("http://localhost/hallinta/kirjaudu")).toBe("noindex, nofollow");
    expect((await sitemap(new Request("http://localhost/sitemap.xml"), context)).status).toBe(200);
    expect(await (await robots(new Request("http://localhost/robots.txt"), context)).text()).toContain("Sitemap: http://localhost/sitemap.xml");
    // Behind a proxy the server's own address is not the visitor's.
    const proxied = { headers: { host: "taide.example", "x-forwarded-proto": "https" } };
    expect(await (await robots(new Request("http://0.0.0.0:3000/robots.txt", proxied), context)).text()).toContain("Sitemap: https://taide.example/sitemap.xml");
    expect(await (await sitemap(new Request("http://0.0.0.0:3000/sitemap.xml", proxied), context)).text()).toContain("<loc>https://taide.example/teokset</loc>");
  });

  it("are told noindex when the setting can't be read", async () => {
    await env.teardown();
    forgetSearchVisibility();
    expect(await headerFor("http://localhost/")).toBe("noindex, nofollow");
    env = await setupTestEnvironment();
  });
});
