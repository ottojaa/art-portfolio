import { promises as fs } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Corners } from "@/lib/db/schema";
import { t } from "@/lib/labels";
import { MAX_UPLOAD_BYTES, PhotoError } from "@/lib/photos/errors";
import { addPhoto, parseCorners, recropPhoto } from "@/lib/photos/pipeline";
import { renditionDir, sha256 } from "@/lib/photos/storage";
import { fixture, makeArtwork, phoneJpeg, quadrantImage, setupTestEnvironment } from "./helpers";

let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
});
afterEach(async () => {
  await env.teardown();
});

async function filesUnder(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
}

async function rendition(id: string) {
  return env.db.selectFrom("photo_renditions").selectAll().where("id", "=", id).executeTakeFirstOrThrow();
}

async function pixelAt(file: string, x: number, y: number) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const i = (Math.floor(y * (info.height - 1)) * info.width + Math.floor(x * (info.width - 1))) * info.channels;
  return [data[i]!, data[i + 1]!, data[i + 2]!];
}

const near = (actual: number[], expected: number[], tolerance = 14) =>
  actual.every((value, i) => Math.abs(value - expected[i]!) <= tolerance);

async function expectRefused(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(PhotoError);
  expect((error as PhotoError).code).toBe(code);
  // Every refusal has a message in Finnish.
  expect(t.photo.errors[code as keyof typeof t.photo.errors]).toBeTruthy();
}

describe("photo pipeline", () => {
  it("turns a phone JPEG by its EXIF orientation and publishes no metadata", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 90, heightCm: 60 });
    const bytes = await phoneJpeg(900, 600);
    const started = Date.now();
    const result = await addPhoto(env.db, { artworkId, bytes, filename: "IMG_0001.JPG", corners: null });
    console.log(`900 × 600 JPEG processed in ${Date.now() - started} ms`);

    const photo = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", result.photoId).executeTakeFirstOrThrow();
    expect([photo.width, photo.height]).toEqual([900, 600]);
    expect(photo.is_main).toBe(true);

    const r = await rendition(result.renditionId);
    expect(r.width / r.height).toBeCloseTo(1.5, 2);
    for (const file of r.files) {
      const full = path.join(renditionDir(r.id), file.file);
      const meta = await sharp(full).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      const raw = await fs.readFile(full);
      expect(raw.includes(Buffer.from("Secret Model"))).toBe(false);
      expect(raw.includes(Buffer.from("TestPhone"))).toBe(false);
    }
    // The white marker is top-left once the photo is turned upright.
    const webp = r.files.find((f) => f.format === "webp")!;
    expect(near(await pixelAt(path.join(renditionDir(r.id), webp.file), 0.02, 0.02), [255, 255, 255])).toBe(true);
    expect(near(await pixelAt(path.join(renditionDir(r.id), webp.file), 0.75, 0.25), [40, 90, 200])).toBe(true);
  });

  it("keeps the original byte for byte, read-only, outside anything public", async () => {
    const artworkId = await makeArtwork(env.db);
    const bytes = await phoneJpeg(600, 400);
    const { photoId } = await addPhoto(env.db, { artworkId, bytes, filename: "a.jpg", corners: null });
    const photo = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", photoId).executeTakeFirstOrThrow();
    const stored = path.join(env.storage, photo.original_path);
    expect((await fs.readFile(stored)).equals(bytes)).toBe(true);
    expect(photo.original_sha256).toBe(sha256(bytes));
    expect((await fs.stat(stored)).mode & 0o222).toBe(0);
    expect(stored.split(path.sep)).not.toContain("public");
    await expect(fs.writeFile(stored, "x")).rejects.toThrow();
  });

  it("reads HEIC and converts its colour profile to sRGB", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 60, heightCm: 40 });
    const { photoId, renditionId } = await addPhoto(env.db, {
      artworkId,
      bytes: await fixture("quadrants-p3.heic"),
      filename: "IMG_0002.HEIC",
      corners: null
    });
    const photo = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", photoId).executeTakeFirstOrThrow();
    expect([photo.width, photo.height, photo.original_mime]).toEqual([600, 400, "image/heic"]);
    const r = await rendition(renditionId);
    const file = path.join(renditionDir(r.id), r.files.find((f) => f.format === "webp")!.file);
    // The fixture was made from these sRGB colours and stored as Display P3: they must come back as they were.
    expect(near(await pixelAt(file, 0.75, 0.25), [40, 90, 200])).toBe(true);
    expect(near(await pixelAt(file, 0.25, 0.75), [230, 200, 50])).toBe(true);
    expect(near(await pixelAt(file, 0.02, 0.02), [255, 255, 255])).toBe(true);
  });

  it("measures the painting: palette, colour families and the 16 × 16 brightness map", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 60, heightCm: 40 });
    const bytes = await quadrantImage(600, 400).png().toBuffer();
    const { renditionId } = await addPhoto(env.db, { artworkId, bytes, filename: "q.png", corners: null });
    const r = await rendition(renditionId);
    expect(r.colours).toEqual(["punainen", "keltainen", "vihreä", "sininen"]);
    expect(r.palette.length).toBe(4);
    expect(r.luminance.n).toBe(16);
    for (const key of ["lo", "mid", "hi"] as const) expect(r.luminance[key]).toHaveLength(256);
    // Top-left cell is the white marker; the bottom-right cell is the green quadrant (luma ≈ 0.43).
    expect(r.luminance.mid[0]).toBe(100);
    expect(r.luminance.mid[255]).toBeGreaterThan(38);
    expect(r.luminance.mid[255]).toBeLessThan(48);
    expect(r.lqip).toMatch(/^data:image\/webp;base64,/);
    expect(r.average_colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(r.files.map((f) => f.format))).toEqual(new Set(["avif", "webp"]));
  });

  it("straightens a keystoned painting from its corners to its real shape", async () => {
    // A 1000 × 800 "photo" with the painting as a trapezoid: four coloured dots at its corners on a grey wall.
    const width = 1000, height = 800;
    const corners: Corners = [
      { x: 200, y: 150 },
      { x: 850, y: 100 },
      { x: 900, y: 700 },
      { x: 150, y: 650 }
    ];
    const dots: [number, number, number][] = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="100%" height="100%" fill="#777"/>
      <polygon points="${corners.map((p) => `${p.x},${p.y}`).join(" ")}" fill="#ddd"/>
      ${corners.map((p, i) => `<circle cx="${p.x}" cy="${p.y}" r="24" fill="rgb(${dots[i]!.join(",")})"/>`).join("")}
    </svg>`;
    const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
    const artworkId = await makeArtwork(env.db, { widthCm: 150, heightCm: 100 });
    const { renditionId, warnings } = await addPhoto(env.db, { artworkId, bytes, filename: "k.png", corners });
    const r = await rendition(renditionId);
    expect(r.width / r.height).toBeCloseTo(1.5, 2);
    expect(r.corners).toEqual(corners);
    expect(warnings).toEqual([]);
    const file = path.join(renditionDir(r.id), r.files.find((f) => f.format === "webp")!.file);
    expect(near(await pixelAt(file, 0.003, 0.003), dots[0]!, 40)).toBe(true);
    expect(near(await pixelAt(file, 0.997, 0.003), dots[1]!, 40)).toBe(true);
    expect(near(await pixelAt(file, 0.997, 0.997), dots[2]!, 40)).toBe(true);
    expect(near(await pixelAt(file, 0.003, 0.997), dots[3]!, 40)).toBe(true);
    expect(near(await pixelAt(file, 0.5, 0.5), [221, 221, 221])).toBe(true);
  });

  it("warns when the corners' shape disagrees with the real size", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 50, heightCm: 100 });
    const bytes = await quadrantImage(600, 400).png().toBuffer();
    const corners = parseCorners(["0,0", "600,0", "600,400", "0,400"]) as Corners;
    const { warnings } = await addPhoto(env.db, { artworkId, bytes, filename: "q.png", corners });
    expect(warnings).toEqual(["muoto"]);
  });

  it("crops again from the original at any time, leaving the original untouched", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 60, heightCm: 40 });
    const bytes = await quadrantImage(600, 400).jpeg().toBuffer();
    const first = await addPhoto(env.db, { artworkId, bytes, filename: "q.jpg", corners: null });
    const photo = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", first.photoId).executeTakeFirstOrThrow();
    const before = await fs.stat(path.join(env.storage, photo.original_path));

    const corners: Corners = [{ x: 300, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 200 }, { x: 300, y: 200 }];
    const second = await recropPhoto(env.db, first.photoId, corners);
    expect(second.renditionId).not.toBe(first.renditionId);
    const updated = await env.db.selectFrom("artwork_photos").selectAll().where("id", "=", first.photoId).executeTakeFirstOrThrow();
    expect(updated.rendition_id).toBe(second.renditionId);
    const r = await rendition(second.renditionId);
    const file = path.join(renditionDir(r.id), r.files.find((f) => f.format === "webp")!.file);
    expect(near(await pixelAt(file, 0.5, 0.5), [40, 90, 200], 20)).toBe(true);

    const after = await fs.stat(path.join(env.storage, photo.original_path));
    expect(after.mtimeMs).toBe(before.mtimeMs);
    expect((await fs.readFile(path.join(env.storage, photo.original_path))).equals(bytes)).toBe(true);
  });

  it("refuses a file that isn't a picture, in Finnish, leaving nothing behind", async () => {
    const artworkId = await makeArtwork(env.db);
    await expectRefused(addPhoto(env.db, { artworkId, bytes: Buffer.from("GIF89a not allowed"), filename: "x.gif", corners: null }), "tyyppi");
    await expectRefused(addPhoto(env.db, { artworkId, bytes: Buffer.from("%PDF-1.7"), filename: "x.jpg", corners: null }), "tyyppi");
    await expectRefused(addPhoto(env.db, { artworkId, bytes: Buffer.alloc(0), filename: "", corners: null }), "tyhja");
    expect(await filesUnder(env.storage)).toEqual([]);
  });

  it("refuses a broken picture, leaving nothing behind", async () => {
    const artworkId = await makeArtwork(env.db);
    const good = await quadrantImage(600, 400).jpeg().toBuffer();
    const broken = Buffer.concat([good.subarray(0, 600), Buffer.alloc(2000, 7)]);
    await expectRefused(addPhoto(env.db, { artworkId, bytes: broken, filename: "broken.jpg", corners: null }), "rikki");
    expect(await env.db.selectFrom("artwork_photos").select("id").execute()).toEqual([]);
    expect(await filesUnder(env.storage)).toEqual([]);
  });

  it("refuses a file over 50 MB", async () => {
    const artworkId = await makeArtwork(env.db);
    const big = Buffer.alloc(MAX_UPLOAD_BYTES + 1);
    big.set([0xff, 0xd8, 0xff, 0xe0]);
    await expectRefused(addPhoto(env.db, { artworkId, bytes: big, filename: "big.jpg", corners: null }), "koko");
  });

  it("refuses corners outside the photo or out of order", async () => {
    const artworkId = await makeArtwork(env.db);
    const bytes = await quadrantImage(600, 400).png().toBuffer();
    const outside: Corners = [{ x: 0, y: 0 }, { x: 700, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }];
    const crossed: Corners = [{ x: 0, y: 0 }, { x: 600, y: 400 }, { x: 600, y: 0 }, { x: 0, y: 400 }];
    await expectRefused(addPhoto(env.db, { artworkId, bytes, filename: "q.png", corners: outside }), "kulmat");
    await expectRefused(addPhoto(env.db, { artworkId, bytes, filename: "q.png", corners: crossed }), "kulmat");
    expect(parseCorners(["1,2", "3,4", "x", "5,6"])).toBe("invalid");
    expect(parseCorners(["", "", "", ""])).toBeNull();
  });

  it("leaves no file and no row when recording the upload fails", async () => {
    const artworkId = await makeArtwork(env.db);
    const bytes = await quadrantImage(600, 400).png().toBuffer();
    const spy = vi.spyOn(env.db, "transaction").mockImplementation(() => {
      throw new Error("database went away");
    });
    await expectRefused(addPhoto(env.db, { artworkId, bytes, filename: "q.png", corners: null }), "tuntematon");
    spy.mockRestore();
    expect(await env.db.selectFrom("artwork_photos").select("id").execute()).toEqual([]);
    expect(await env.db.selectFrom("photo_renditions").select("id").execute()).toEqual([]);
    expect(await filesUnder(env.storage)).toEqual([]);
  });

  it("handles a phone-sized photo (12 megapixels) in reasonable time", async () => {
    const artworkId = await makeArtwork(env.db, { widthCm: 200, heightCm: 150 });
    const bytes = await phoneJpeg(4032, 3024);
    const corners: Corners = [{ x: 300, y: 250 }, { x: 3800, y: 200 }, { x: 3900, y: 2900 }, { x: 200, y: 2800 }];
    const started = Date.now();
    const { renditionId } = await addPhoto(env.db, { artworkId, bytes, filename: "IMG_1234.JPG", corners });
    const elapsed = Date.now() - started;
    console.log(`12 MP phone photo with corners processed in ${elapsed} ms`);
    const r = await rendition(renditionId);
    expect(Math.max(...r.files.map((f) => f.width))).toBe(3600);
    expect(elapsed).toBeLessThan(60_000);
  });
});

describe("photo error messages", () => {
  it("never share a code with a CMS form error, so each address shows the right message", async () => {
    const { formErrors } = await import("@/components/cms/notice");
    const { t } = await import("@/lib/labels");
    const shared = Object.keys(formErrors).filter((code) => code in t.photo.errors);
    expect(shared).toEqual([]);
  });
});
