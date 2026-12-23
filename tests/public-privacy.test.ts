// What the public side can learn: published works only, whether *this device* hearted a work, and never a name.
import { promises as fs } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setArtworkStatus, updateArtwork, getArtworkForCms } from "@/lib/artworks/repo";
import { artworkInput } from "@/lib/artworks/input";
import { ensureCoreDocuments } from "@/lib/documents/repo";
import { giveHeart } from "@/lib/hearts/repo";
import { addPhoto } from "@/lib/photos/pipeline";
import * as queries from "@/lib/public/queries";
import { fakeCookieJar, makeArtwork, quadrantImage, setupTestEnvironment } from "./helpers";

const jar = { current: fakeCookieJar() };
vi.mock("next/headers", () => ({
  cookies: async () => jar.current,
  headers: async () => new Headers()
}));

const SECRET_GIVEN = "Salainen Serkku";
const SECRET_HEART = "Salainen Sydän";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
let published: string, draft: string, hidden: string;
beforeEach(async () => {
  env = await setupTestEnvironment();
  await ensureCoreDocuments(env.db);
  const png = await quadrantImage(300, 200).png().toBuffer();
  published = await makeArtwork(env.db, { title: "Julkinen teos" });
  const loaded = (await getArtworkForCms(env.db, published))!;
  await updateArtwork(env.db, published, loaded.artwork.revision, artworkInput.parse({ title: "Julkinen teos", widthCm: 120, heightCm: 80, given: true, givenTo: SECRET_GIVEN }));
  await setArtworkStatus(env.db, published, "published");
  draft = await makeArtwork(env.db, { title: "Luonnosteos" });
  hidden = await makeArtwork(env.db, { title: "Piiloteos" });
  await setArtworkStatus(env.db, hidden, "hidden");
  for (const id of [published, draft, hidden]) await addPhoto(env.db, { artworkId: id, bytes: png, filename: "q.png", corners: null });
  await giveHeart(env.db, published, "another-device", SECRET_HEART);
  jar.current = fakeCookieJar();
});
afterEach(async () => {
  await env.teardown();
});

const leaks = (value: unknown) => {
  const text = JSON.stringify(value) ?? "";
  return ["Salainen", "Luonnosteos", "Piiloteos", "given_to", "givenTo"].filter((secret) => text.includes(secret));
};

describe("the public queries", () => {
  it("show published works only, and no names of people", async () => {
    const results = [
      await queries.publicArtworkCards(env.db),
      await queries.publicArtworkCards(env.db, { newestFirst: true, limit: 10 }),
      await queries.publicArtworkBySlug(env.db, "julkinen-teos"),
      await queries.publicArtworkBySlug(env.db, "luonnosteos"),
      await queries.publicArtworkBySlug(env.db, "piiloteos"),
      await queries.publicSettings(env.db),
      await queries.publicPageLinks(env.db),
      await queries.publicHomeContent(env.db),
      await queries.publicViewerEntries(env.db)
    ];
    expect(results.map(leaks).flat()).toEqual([]);
    expect(results[0]).toHaveLength(1);
    expect((results[2] as Awaited<ReturnType<typeof queries.publicArtworkBySlug>>)?.artwork.given).toBe(true);
    expect(results[3]).toBeUndefined();
    expect(results[4]).toBeUndefined();
    // The viewer lists only works with a live picture (a photo added after publishing waits for Julkaise).
    expect(results[8]).toHaveLength((results[0] as Awaited<ReturnType<typeof queries.publicArtworkCards>>).filter((w) => w.picture).length);
  });

  it("give the viewer's list of works without anything private", async () => {
    const shown = await makeArtwork(env.db, { title: "Näkyvä teos" });
    await addPhoto(env.db, { artworkId: shown, bytes: await quadrantImage(300, 200).png().toBuffer(), filename: "n.png", corners: null });
    await setArtworkStatus(env.db, shown, "published");
    const { GET } = await import("@/app/api/teokset/route");
    const response = await GET(new Request("http://localhost/api/teokset"), { params: Promise.resolve({}) } as never);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.map((w: { title: string }) => w.title)).toEqual(["Näkyvä teos"]);
    expect(leaks(body)).toEqual([]);
    expect(Object.keys(body[0]).sort()).toEqual(["heightCm", "picture", "slug", "title", "turnable", "valoTint", "wallColour", "widthCm", "year"]);
  });

  it("name their columns and never touch the private ones", async () => {
    const source = await fs.readFile(path.join(process.cwd(), "lib/public/queries.ts"), "utf8");
    const code = source.replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/given_to|selectAll|hearts/);
  });

  it("serve a published work's pictures to anyone, and a draft's to no visitor", async () => {
    const { servePicture } = await import("@/lib/pictures-route");
    const pictures = await env.db
      .selectFrom("photo_renditions")
      .innerJoin("artwork_photos", "artwork_photos.id", "photo_renditions.photo_id")
      .select(["photo_renditions.id", "photo_renditions.files", "artwork_photos.artwork_id"])
      .execute();
    for (const picture of pictures) {
      const file = picture.files[0]!.file;
      const response = await servePicture(picture.id, file);
      if (picture.artwork_id === published) {
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
        expect(response.headers.get("cdn-cache-control")).toBe("public, max-age=3600");
        expect(response.headers.get("content-type")).toMatch(/^image\/(avif|webp)$/);
      } else {
        expect(response.status).toBe(404);
      }
      expect((await servePicture(picture.id, "../../originals")).status).toBe(404);
    }
    expect((await servePicture("not-a-uuid", "480.webp")).status).toBe(404);
  });
});

describe("the heart API", () => {
  const request = (method: string, body?: unknown, origin = "http://localhost") =>
    new Request("http://localhost/api/sydan", {
      method,
      headers: { host: "localhost", origin, "content-type": "application/json", "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250)}` },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  const status = async (ids: string[]) => {
    const { heartStatus } = await import("@/lib/hearts/api");
    return (await heartStatus(new Request(`http://localhost/api/sydan?teos=${ids.join(",")}`))).json();
  };

  it("tells a device only its own hearts, never a name or a count", async () => {
    const { changeHeart } = await import("@/lib/hearts/api");
    expect(await status([published])).toEqual({ hearted: [] });

    const response = await changeHeart(request("POST", { artworkId: published, name: "Mummon Kummi" }), true);
    expect(await response.json()).toEqual({ hearted: true });
    const deviceA = jar.current.values.get("sydan");
    expect(deviceA).toBeTruthy();
    expect(await status([published, draft])).toEqual({ hearted: [published] });

    jar.current = fakeCookieJar();
    expect(await status([published])).toEqual({ hearted: [] });

    jar.current = fakeCookieJar({ sydan: deviceA! });
    expect(await (await changeHeart(request("DELETE", { artworkId: published }), false)).json()).toEqual({ hearted: false });
    expect(await status([published])).toEqual({ hearted: [] });
    const names = await env.db.selectFrom("hearts").select("name").execute();
    expect(names.map((n) => n.name)).toEqual([SECRET_HEART]);
  });

  it("needs a name, limits its length, ignores bots and refuses other sites", async () => {
    const { changeHeart } = await import("@/lib/hearts/api");
    expect((await changeHeart(request("POST", { artworkId: published, name: "  " }), true)).status).toBe(400);
    expect((await changeHeart(request("POST", { artworkId: published, name: "x".repeat(81) }), true)).status).toBe(400);
    expect((await changeHeart(request("POST", { artworkId: published, name: "Ok" }, "https://elsewhere.example"), true)).status).toBe(403);
    expect((await changeHeart(request("POST", { artworkId: draft, name: "Ok" }), true)).status).toBe(404);
    const bot = await changeHeart(request("POST", { artworkId: published, name: "Bot", website: "http://spam" }), true);
    expect(await bot.json()).toEqual({ hearted: true });
    expect((await env.db.selectFrom("hearts").select("name").execute()).map((h) => h.name)).toEqual([SECRET_HEART]);
  });

  it("is rate limited", async () => {
    const { changeHeart } = await import("@/lib/hearts/api");
    const fixed = () =>
      new Request("http://localhost/api/sydan", {
        method: "POST",
        headers: { host: "localhost", origin: "http://localhost", "x-forwarded-for": "203.0.113.7" },
        body: JSON.stringify({ artworkId: published, name: "Toistaja" })
      });
    const codes: number[] = [];
    for (let i = 0; i < 32; i++) codes.push((await changeHeart(fixed(), true)).status);
    expect(codes.slice(0, 30).every((c) => c === 200)).toBe(true);
    expect(codes.slice(30)).toEqual([429, 429]);
  });
});
