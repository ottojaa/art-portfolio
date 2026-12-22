// The CMS's artwork model: a published work's edits wait for Julkaise, photos included; her order; uploads that
// are sent twice; marking a work given from the hearts page; values she has used before.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { artworkSuggestions, cmsArtwork, cmsArtworkCards } from "@/lib/artworks/cms-view";
import { artworkInput } from "@/lib/artworks/input";
import { previewArtwork } from "@/lib/artworks/preview";
import { discardPending, markGiven, publishArtwork, saveArtworkEdits, unpublishArtwork } from "@/lib/artworks/pending";
import { binPhoto, makeMainPhoto, NeedsSizeError, orderPhotos, reorderArtworks } from "@/lib/artworks/repo";
import { ConflictError } from "@/lib/errors";
import { giveHeart } from "@/lib/hearts/repo";
import { addPhoto, recropPhoto } from "@/lib/photos/pipeline";
import { readOriginal, sha256 } from "@/lib/photos/storage";
import { publicArtworkBySlug, publicArtworkCards } from "@/lib/public/queries";
import { makeArtwork, quadrantImage, setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
});
afterEach(async () => {
  await env.teardown();
});

const view = async (id: string) => (await cmsArtwork(env.db, id))!;
const form = (values: Record<string, unknown>) => artworkInput.parse({ title: "Kehät", widthCm: 120, heightCm: 80, ...values });
const png = (w = 300, h = 200) => quadrantImage(w, h).png().toBuffer();
const photo = async (artworkId: string, extra: Record<string, unknown> = {}) =>
  addPhoto(env.db, { artworkId, bytes: await png(), filename: "kuva.png", corners: null, ...extra });

async function publishedWork(title = "Kehät") {
  const id = await makeArtwork(env.db, { title });
  const first = await photo(id);
  await publishArtwork(env.db, id, (await view(id)).revision);
  return { id, first };
}

describe("a work's own wall and room", () => {
  it("waits for Julkaise like any edit, then shows on its public page", async () => {
    const { id } = await publishedWork();
    const room = { set: "tv", props: ["tv", "kasvi"], wall: "#123456" };
    const revision = await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ wallColour: "#b7bfae", valoTint: "#8d4a3b", bandColour: "#c9cf5c", room }));
    expect((await view(id)).input).toMatchObject({ wallColour: "#b7bfae", valoTint: "#8d4a3b", bandColour: "#c9cf5c", room });
    const before = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect([before.wallColour, before.valoTint, before.bandColour, before.room]).toEqual([null, null, null, null]);

    await publishArtwork(env.db, id, revision);
    const after = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect(after).toMatchObject({ wallColour: "#b7bfae", valoTint: "#8d4a3b", bandColour: "#c9cf5c", room });

    // Turning its own room off goes back to the site's, again only on Julkaise.
    const again = await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ wallColour: "", room: null }));
    expect((await publicArtworkBySlug(env.db, "kehat"))!.artwork.room).toEqual(room);
    await publishArtwork(env.db, id, again);
    const off = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect(off.room).toBeNull();
    expect(off.wallColour).toBeNull();
  });

  it("draws the editor's preview from the form as Julkaise would", async () => {
    const { id } = await publishedWork();
    const work = await view(id);
    const preview = previewArtwork(work, form({ title: "Uusi nimi", valoTint: "#8d4a3b", room: { set: "lukunurkka", props: null, wall: "sivu" } }));
    expect(preview).toMatchObject({ id, slug: work.slug, title: "Uusi nimi", valoTint: "#8d4a3b", room: { set: "lukunurkka", props: null, wall: "sivu" } });
    expect(preview.picture?.renditionId).toBe(work.photos.find((p) => p.isMain)?.picture?.renditionId);
  });
});

describe("a published work", () => {
  it("keeps showing the published text while she types, until Julkaise", async () => {
    const { id } = await publishedWork();
    let revision = await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ title: "Kehät ja", description: "Puoli lau" }));
    revision = await saveArtworkEdits(env.db, id, revision, form({ title: "Kehät ja viivat", description: "Puoli lausetta." }));

    const publicNow = await publicArtworkBySlug(env.db, "kehat");
    expect(publicNow?.artwork.title).toBe("Kehät");
    expect(publicNow?.artwork.description).toBe("");
    expect((await view(id)).input.title).toBe("Kehät ja viivat");
    expect((await view(id)).hasPending).toBe(true);
    expect((await cmsArtworkCards(env.db))[0]).toMatchObject({ title: "Kehät ja viivat", hasPending: true, status: "published" });

    await publishArtwork(env.db, id, revision);
    const live = await publicArtworkBySlug(env.db, "kehat-ja-viivat");
    expect(live?.artwork.description).toBe("Puoli lausetta.");
    // The old address still leads to it.
    expect((await publicArtworkBySlug(env.db, "kehat"))?.canonicalSlug).toBe("kehat-ja-viivat");
    expect((await view(id)).hasPending).toBe(false);
  });

  it("keeps new photos, new crops, the main photo and removals waiting too", async () => {
    const { id, first } = await publishedWork();
    const second = await photo(id);
    await recropPhoto(env.db, first.photoId, [
      { x: 30, y: 20 },
      { x: 270, y: 20 },
      { x: 270, y: 180 },
      { x: 30, y: 180 }
    ]);
    await makeMainPhoto(env.db, second.photoId);
    let publicNow = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect(publicNow.pictures.map((p) => p.renditionId)).toEqual([first.renditionId]);
    expect((await publicArtworkCards(env.db))[0]!.picture?.renditionId).toBe(first.renditionId);

    const editor = await view(id);
    expect(editor.photos.map((p) => [p.id, p.isMain, p.waiting])).toEqual([
      [first.photoId, false, true],
      [second.photoId, true, true]
    ]);
    await binPhoto(env.db, first.photoId, true);
    expect((await view(id)).photos.map((p) => p.id)).toEqual([second.photoId]);
    // Still public until Julkaise.
    publicNow = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect(publicNow.pictures).toHaveLength(1);
    expect(publicNow.pictures[0]!.renditionId).toBe(first.renditionId);

    await publishArtwork(env.db, id, (await view(id)).revision);
    publicNow = (await publicArtworkBySlug(env.db, "kehat"))!.artwork;
    expect(publicNow.pictures.map((p) => p.renditionId)).toEqual([second.renditionId]);
    // The removed photo is in the bin with its newest crop, and comes back showing it.
    const binned = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", first.photoId).executeTakeFirstOrThrow();
    expect(binned.deleted_at).not.toBeNull();
    expect(binned.rendition_id).not.toBe(first.renditionId);
    await binPhoto(env.db, first.photoId, false);
    expect((await publicArtworkBySlug(env.db, "kehat"))!.artwork.pictures).toHaveLength(2);
  });

  it("can forget what waits; photos that only waited go to the bin, not away", async () => {
    const { id } = await publishedWork();
    await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ title: "Väärä nimi" }));
    const extra = await photo(id);
    await discardPending(env.db, id, (await view(id)).revision);
    const editor = await view(id);
    expect(editor.input.title).toBe("Kehät");
    expect(editor.photos).toHaveLength(1);
    const binned = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", extra.photoId).executeTakeFirstOrThrow();
    expect(binned).toMatchObject({ rendition_id: extra.renditionId });
    expect(binned.deleted_at).not.toBeNull();
  });

  it("applies what waits when it is hidden, since nothing is public any more", async () => {
    const { id } = await publishedWork();
    await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ title: "Piilossa" }));
    await unpublishArtwork(env.db, id, "hidden");
    const row = await env.db.selectFrom("artworks").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
    expect(row).toMatchObject({ status: "hidden", title: "Piilossa", pending: null });
    expect(await publicArtworkBySlug(env.db, "piilossa")).toBeUndefined();
  });

  it("refuses a save or a Julkaise from a window that is out of date", async () => {
    const { id } = await publishedWork();
    const loaded = (await view(id)).revision;
    await saveArtworkEdits(env.db, id, loaded, form({ title: "Ensimmäinen ikkuna" }));
    await expect(saveArtworkEdits(env.db, id, loaded, form({ title: "Toinen ikkuna" }))).rejects.toBeInstanceOf(ConflictError);
    await expect(publishArtwork(env.db, id, loaded)).rejects.toBeInstanceOf(ConflictError);
    expect((await view(id)).input.title).toBe("Ensimmäinen ikkuna");
  });
});

describe("a draft", () => {
  it("saves straight in, may lack a size while she types, and needs one to publish", async () => {
    const id = await makeArtwork(env.db, { title: "Luonnos", widthCm: null, heightCm: null });
    const revision = await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ title: "Luonnos", widthCm: null, heightCm: null, year: 2024 }));
    const row = await env.db.selectFrom("artworks").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
    expect(row).toMatchObject({ year: 2024, pending: null, status: "draft" });
    await expect(publishArtwork(env.db, id, revision)).rejects.toBeInstanceOf(NeedsSizeError);
    const sized = await saveArtworkEdits(env.db, id, revision, form({ title: "Luonnos", widthCm: 60, heightCm: 50 }));
    await publishArtwork(env.db, id, sized);
    expect((await publicArtworkBySlug(env.db, "luonnos"))?.artwork.widthCm).toBe(60);
  });

  it("puts its photos in her order straight away", async () => {
    const id = await makeArtwork(env.db);
    const a = await photo(id);
    const b = await photo(id);
    await orderPhotos(env.db, id, [b.photoId, a.photoId]);
    expect((await view(id)).photos.map((p) => p.id)).toEqual([b.photoId, a.photoId]);
    expect((await view(id)).photos[1]!.isMain).toBe(true);
  });

  it("shows how much of the main photo each found colour covers", async () => {
    const id = await makeArtwork(env.db);
    await photo(id);
    const { coloursFound, colourShares } = await view(id);
    expect(coloursFound.length).toBeGreaterThan(0);
    for (const family of coloursFound) expect(colourShares[family]).toBeGreaterThanOrEqual(0.05);
  });
});

describe("her order", () => {
  it("is saved as the list she dragged, and refused if the list is out of date", async () => {
    const ids = [await makeArtwork(env.db, { title: "A" }), await makeArtwork(env.db, { title: "B" }), await makeArtwork(env.db, { title: "C" })];
    await reorderArtworks(env.db, [ids[2]!, ids[0]!, ids[1]!]);
    expect((await cmsArtworkCards(env.db)).map((c) => c.title)).toEqual(["C", "A", "B"]);
    await expect(reorderArtworks(env.db, [ids[0]!, ids[1]!])).rejects.toBeInstanceOf(ConflictError);
    await expect(reorderArtworks(env.db, [ids[0]!, ids[0]!, ids[1]!])).rejects.toBeInstanceOf(ConflictError);
    expect((await cmsArtworkCards(env.db)).map((c) => c.title)).toEqual(["C", "A", "B"]);
  });
});

describe("an upload sent again", () => {
  it("with the same key returns the photo already stored", async () => {
    const id = await makeArtwork(env.db);
    const first = await photo(id, { clientKey: "upload-1" });
    const again = await photo(id, { clientKey: "upload-1" });
    expect(again.photoId).toBe(first.photoId);
    const other = await photo(id, { clientKey: "upload-2" });
    expect(other.photoId).not.toBe(first.photoId);
    expect((await view(id)).photos).toHaveLength(2);
  });
});

describe("the light fix", () => {
  it("brightens the web pictures, keeps the original, and is remembered with the crop", async () => {
    const id = await makeArtwork(env.db);
    const first = await photo(id);
    const before = await env.db.selectFrom("photo_renditions").selectAll().where("id", "=", first.renditionId).executeTakeFirstOrThrow();
    const original = await env.db.selectFrom("artwork_photos").select("original_sha256").where("id", "=", first.photoId).executeTakeFirstOrThrow();
    const lighter = await recropPhoto(env.db, first.photoId, null, { adjust: { brightness: 0.8, warmth: 0 } });
    const after = await env.db.selectFrom("photo_renditions").selectAll().where("id", "=", lighter.renditionId).executeTakeFirstOrThrow();
    const luma = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
    expect(luma(after.average_colour)).toBeGreaterThan(luma(before.average_colour));
    expect(after.adjust).toEqual({ brightness: 0.8, warmth: 0 });
    expect((await view(id)).photos[0]!.adjust).toEqual({ brightness: 0.8, warmth: 0 });
    const still = await env.db.selectFrom("artwork_photos").select(["original_sha256", "original_path"]).where("id", "=", first.photoId).executeTakeFirstOrThrow();
    expect(still.original_sha256).toBe(original.original_sha256);
    // The file itself, byte for byte.
    expect(sha256(await readOriginal(still.original_path))).toBe(original.original_sha256);
  });
});

describe("giving a work from the hearts page", () => {
  it("marks it given at once, keeps the name private, and a later Julkaise keeps it", async () => {
    const { id } = await publishedWork();
    await giveHeart(env.db, id, "device-1", "Sukulainen Yksi");
    await saveArtworkEdits(env.db, id, (await view(id)).revision, form({ description: "Uusi teksti." }));
    await markGiven(env.db, id, "Sukulainen Yksi");
    const publicNow = (await publicArtworkBySlug(env.db, "kehat"))!;
    expect(publicNow.artwork.given).toBe(true);
    expect(JSON.stringify(publicNow)).not.toContain("Sukulainen");
    await publishArtwork(env.db, id, (await view(id)).revision);
    const row = await env.db.selectFrom("artworks").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
    expect(row).toMatchObject({ given: true, given_to: "Sukulainen Yksi", description: "Uusi teksti." });
  });
});

describe("values she has used before", () => {
  it("are offered: media, frames, other supports and people", async () => {
    const id = await makeArtwork(env.db, { media: ["akryyli", "kollaasi"], frame: "tammi", support: "muu", supportOther: "puulevy", given: true, givenTo: "Täti" });
    await publishArtwork(env.db, id, (await view(id)).revision);
    await giveHeart(env.db, id, "device-2", "Serkku");
    const suggestions = await artworkSuggestions(env.db);
    expect(suggestions.media).toEqual(expect.arrayContaining(["akryyli", "kollaasi"]));
    expect(suggestions.frames).toEqual(["tammi"]);
    expect(suggestions.supports).toEqual(["puulevy"]);
    expect(suggestions.people).toEqual(["Serkku", "Täti"]);
  });
});
