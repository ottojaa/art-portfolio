import { sql } from "kysely";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { artworkInput } from "@/lib/artworks/input";
import {
  binArtwork,
  binPhoto,
  getArtworkForCms,
  moveArtwork,
  NeedsSizeError,
  setArtworkStatus,
  updateArtwork
} from "@/lib/artworks/repo";
import { slugify } from "@/lib/artworks/slug";
import { ConflictError } from "@/lib/errors";
import { addPhoto } from "@/lib/photos/pipeline";
import { publicArtworkBySlug, publicArtworkCards } from "@/lib/public/queries";
import { makeArtwork, quadrantImage, setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
});
afterEach(async () => {
  await env.teardown();
});

const load = async (id: string) => (await getArtworkForCms(env.db, id))!;
const input = (values: Record<string, unknown>) => artworkInput.parse({ widthCm: 120, heightCm: 80, ...values });

describe("addresses", () => {
  it("are readable, with Finnish letters handled", () => {
    expect(slugify("Yön kukat")).toBe("yon-kukat");
    expect(slugify("Ääriviivat, Åland & syksy!")).toBe("aariviivat-aland-syksy");
    expect(slugify("   ")).toBe("teos");
  });

  it("are unique, and keep working after a rename", async () => {
    const a = await makeArtwork(env.db, { title: "Yön kukat" });
    const b = await makeArtwork(env.db, { title: "Yön kukat" });
    expect((await load(a)).artwork.slug).toBe("yon-kukat");
    expect((await load(b)).artwork.slug).toBe("yon-kukat-2");
    await setArtworkStatus(env.db, a, "published");

    await updateArtwork(env.db, a, (await load(a)).artwork.revision, input({ title: "Kesäyön kukat" }));
    expect((await load(a)).artwork.slug).toBe("kesayon-kukat");
    const old = await publicArtworkBySlug(env.db, "yon-kukat");
    expect(old?.canonicalSlug).toBe("kesayon-kukat");
    expect(old?.artwork.id).toBe(a);
    // The old address stays this work's; another work never takes it.
    await updateArtwork(env.db, b, (await load(b)).artwork.revision, input({ title: "Yön kukat" }));
    expect((await load(b)).artwork.slug).toBe("yon-kukat-2");
  });
});

describe("artworks", () => {
  it("need a size to be published", async () => {
    const id = await makeArtwork(env.db, { widthCm: null, heightCm: null });
    await expect(setArtworkStatus(env.db, id, "published")).rejects.toBeInstanceOf(NeedsSizeError);
    await expect(
      env.db.updateTable("artworks").set({ status: "published" }).where("id", "=", id).execute()
    ).rejects.toThrow(/artworks_size_to_publish/);
    await updateArtwork(env.db, id, (await load(id)).artwork.revision, input({ title: "Testiteos" }));
    await setArtworkStatus(env.db, id, "published");
    await expect(
      updateArtwork(env.db, id, (await load(id)).artwork.revision, input({ title: "Testiteos", widthCm: null }))
    ).rejects.toBeInstanceOf(NeedsSizeError);
  });

  it("refuse a save from a second tab", async () => {
    const id = await makeArtwork(env.db);
    const revision = (await load(id)).artwork.revision;
    await updateArtwork(env.db, id, revision, input({ title: "Ensimmäinen tallennus" }));
    await expect(updateArtwork(env.db, id, revision, input({ title: "Toinen välilehti" }))).rejects.toBeInstanceOf(ConflictError);
    expect((await load(id)).artwork.title).toBe("Ensimmäinen tallennus");
  });

  it("keep all the fields her wish list asks for", async () => {
    const id = await makeArtwork(env.db);
    const values = input({
      title: "Kehät",
      year: 2024,
      support: "paperi",
      media: ["akryyli", "Hiili", "lehtikulta"],
      frame: "valkoinen",
      frameWidthCm: 2.5,
      glazing: "lasi",
      mat: true,
      matWidthCm: 7,
      hangsBothWays: true,
      colourNote: "Oranssia ja viininpunaista kehää",
      description: "Teksti.",
      wallColour: "#2f4a4f",
      given: true,
      givenTo: "Serkku"
    });
    await updateArtwork(env.db, id, (await load(id)).artwork.revision, values);
    const { artwork } = await load(id);
    expect(artwork).toMatchObject({
      year: 2024,
      support: "paperi",
      media: ["akryyli", "hiili", "lehtikulta"],
      frame: "valkoinen",
      frame_width_cm: 2.5,
      glazing: "lasi",
      mat: true,
      mat_width_cm: 7,
      hangs_both_ways: true,
      colour_note: "Oranssia ja viininpunaista kehää",
      wall_colour: "#2f4a4f",
      given: true,
      given_to: "Serkku"
    });
  });

  it("store a textarea's line breaks as plain newlines", () => {
    expect(input({ title: "x", description: "Yksi.\r\n\r\nKaksi." }).description).toBe("Yksi.\n\nKaksi.");
  });

  it("keep her colour corrections when a new photo comes", async () => {
    const id = await makeArtwork(env.db, { title: "Värit", widthCm: 60, heightCm: 40 });
    await updateArtwork(env.db, id, (await load(id)).artwork.revision, input({ title: "Värit", widthCm: 60, heightCm: 40, coloursRemoved: ["punainen"], coloursAdded: ["violetti"] }));
    await addPhoto(env.db, { artworkId: id, bytes: await quadrantImage(600, 400).png().toBuffer(), filename: "a.png", corners: null });
    const second = await addPhoto(env.db, { artworkId: id, bytes: await quadrantImage(300, 200).png().toBuffer(), filename: "b.png", corners: null });
    await setArtworkStatus(env.db, id, "published");
    await env.db.updateTable("artwork_photos").set({ is_main: false }).where("artwork_id", "=", id).execute();
    await env.db.updateTable("artwork_photos").set({ is_main: true }).where("id", "=", second.photoId).execute();
    const { artwork } = await load(id);
    expect(artwork.colours_removed).toEqual(["punainen"]);
    expect(artwork.colours_added).toEqual(["violetti"]);
    const card = (await publicArtworkCards(env.db))[0]!;
    expect(card.colours).toEqual(["keltainen", "vihreä", "sininen", "violetti"]);
    expect((await publicArtworkCards(env.db, { colour: "punainen" })).length).toBe(0);
    expect((await publicArtworkCards(env.db, { colour: "violetti" })).length).toBe(1);
  });

  it("go to the bin and come back, with their photos and originals", async () => {
    const id = await makeArtwork(env.db, { title: "Roskiin" });
    const first = await addPhoto(env.db, { artworkId: id, bytes: await quadrantImage(300, 200).png().toBuffer(), filename: "a.png", corners: null });
    const second = await addPhoto(env.db, { artworkId: id, bytes: await quadrantImage(300, 200).png().toBuffer(), filename: "b.png", corners: null });
    await setArtworkStatus(env.db, id, "published");

    // On a published work, removing a photo waits for Julkaise (tests/cms-artworks.test.ts); this one is a draft.
    await setArtworkStatus(env.db, id, "draft");
    await binPhoto(env.db, first.photoId, true);
    let photos = (await load(id)).photos;
    expect(photos.find((p) => p.id === second.photoId)?.is_main).toBe(true);
    await binPhoto(env.db, first.photoId, false);
    photos = (await load(id)).photos;
    expect(photos.filter((p) => !p.deleted_at)).toHaveLength(2);
    await setArtworkStatus(env.db, id, "published");

    await binArtwork(env.db, id, true);
    expect(await publicArtworkBySlug(env.db, "roskiin")).toBeUndefined();
    expect(await publicArtworkCards(env.db)).toEqual([]);
    await binArtwork(env.db, id, false);
    expect((await publicArtworkBySlug(env.db, "roskiin"))?.artwork.pictures).toHaveLength(2);
    const originals = await env.db.selectFrom("artwork_photos").select(sql<number>`count(*)::int`.as("n")).executeTakeFirstOrThrow();
    expect(originals.n).toBe(2);
  });

  it("keep her own order", async () => {
    const a = await makeArtwork(env.db, { title: "A" });
    const b = await makeArtwork(env.db, { title: "B" });
    const c = await makeArtwork(env.db, { title: "C" });
    for (const id of [a, b, c]) await setArtworkStatus(env.db, id, "published");
    await moveArtwork(env.db, c, -1);
    expect((await publicArtworkCards(env.db)).map((w) => w.title)).toEqual(["A", "C", "B"]);
    await moveArtwork(env.db, a, -1);
    expect((await publicArtworkCards(env.db)).map((w) => w.title)).toEqual(["A", "C", "B"]);
  });
});
