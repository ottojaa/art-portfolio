import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { createArtwork } from "@/lib/artworks/repo";
import { artworkInput } from "@/lib/artworks/input";
import { installDb, type Db } from "@/lib/db";
import { openPglite } from "@/lib/db/pglite";
import { hashPassword } from "@/lib/auth/password";

/** A fresh in-memory database, installed as the app's, and a fresh storage folder. */
export async function setupTestEnvironment() {
  const { db, pglite } = await openPglite();
  installDb(db);
  const storage = await fs.mkdtemp(path.join(os.tmpdir(), "art-portfolio-test-"));
  process.env.STORAGE_DIR = storage;
  return {
    db,
    storage,
    async teardown() {
      installDb(undefined);
      await db.destroy();
      if (!pglite.closed) await pglite.close();
      await fs.rm(storage, { recursive: true, force: true });
    }
  };
}

export async function makeArtwork(db: Db, values: Record<string, unknown> = {}) {
  return createArtwork(db, artworkInput.parse({ title: "Testiteos", widthCm: 120, heightCm: 80, ...values }));
}

export async function makeUser(db: Db, username = "taiteilija", password = "oikea-salasana-123") {
  const { id } = await db
    .insertInto("users")
    .values({ username, password_hash: await hashPassword(password) })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id, username, password };
}

const QUADRANTS: [number, number, number][] = [
  [200, 60, 40],
  [40, 90, 200],
  [230, 200, 50],
  [40, 140, 70]
];

/** Raw RGB: four coloured quadrants and a white marker square in the top-left corner. */
export function quadrantPixels(width: number, height: number) {
  const data = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const q = (y >= height / 2 ? 2 : 0) + (x >= width / 2 ? 1 : 0);
      const marker = x < width / 10 && y < height / 10;
      data.set(marker ? [255, 255, 255] : QUADRANTS[q]!, (y * width + x) * 3);
    }
  }
  return data;
}

export function quadrantImage(width: number, height: number) {
  return sharp(quadrantPixels(width, height), { raw: { width, height, channels: 3 } });
}

/**
 * A JPEG like a phone's: the pixels stored turned 90° with EXIF orientation 6 to turn them back, plus GPS and
 * camera metadata that must never reach a published picture.
 */
export async function phoneJpeg(width: number, height: number) {
  const stored = await quadrantImage(width, height).rotate(-90).raw().toBuffer({ resolveWithObject: true });
  return sharp(stored.data, { raw: { width: stored.info.width, height: stored.info.height, channels: 3 } })
    .jpeg({ quality: 90 })
    .withExif({
      IFD0: { Make: "TestPhone", Model: "Secret Model" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "60/1 10/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "24/1 56/1 0/1" }
    })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

export const fixture = (name: string) => fs.readFile(path.join(import.meta.dirname, "fixtures", name));

/** A fake of next/headers' cookie jar, for calling route code outside Next. */
export function fakeCookieJar(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    get: (name: string) => (values.has(name) ? { name, value: values.get(name)! } : undefined),
    set: (name: string, value: string) => void values.set(name, value),
    delete: (name: string) => void values.delete(name)
  };
}

/** Serves an in-memory database on a localhost port, as `pnpm dev` does, so child processes can use it. */
export async function servedTestDatabase() {
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  const { db, pglite } = await openPglite();
  const net = await import("node:net");
  const port = await new Promise<number>((resolve) => {
    const probe = net.createServer().listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
  const server = new PGLiteSocketServer({ db: pglite, port, host: "127.0.0.1", maxConnections: 8 });
  await server.start();
  return {
    db,
    url: `postgresql://postgres@127.0.0.1:${port}/postgres?sslmode=disable`,
    async close() {
      await server.stop();
      await db.destroy();
    }
  };
}

/** Runs one of the package's tsx scripts with the given environment and stdin. */
export async function runScript(script: string, args: string[], env: Record<string, string>, input = "") {
  const { spawn } = await import("node:child_process");
  return new Promise<{ code: number; output: string }>((resolve) => {
    const child = spawn(path.join(process.cwd(), "node_modules", ".bin", "tsx"), [path.join("scripts", script), ...args], {
      env: { ...process.env, ...env },
      cwd: process.cwd()
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
    child.stdin.end(input);
  });
}
