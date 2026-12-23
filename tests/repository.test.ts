import { promises as fs } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SKIP = new Set(["node_modules", ".next", ".data", ".git", "coverage"]);
const PICTURE = /\.(jpe?g|png|webp|heic|heif|avif|gif|tiff?)$/i;
/**
 * The only pictures allowed in the repository: a generated test pattern (see tests/fixtures/README.md), the
 * home-screen icon drawn from app/icon.svg, and the room's furniture, wall, floor and example wall photo, all CC0 and
 * none showing a painting (public/room/LICENSE.md).
 */
const ALLOWED = new Set([
  "tests/fixtures/quadrants-p3.heic",
  "app/apple-icon.png",
  ...["esimerkkiseina.jpg", "floor.webp", "kasvi.webp", "lamppu.webp", "nojatuoli.webp", "poyta.webp", "sohva.webp", "tv.webp", "wall.webp"].map(
    (file) => `public/room/${file}`
  )
]);

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(path.relative(process.cwd(), full).split(path.sep).join("/"));
  }
  return out;
}

describe("the repository", () => {
  it("holds no photos: pictures of paintings live in the storage folder, never here", async () => {
    const pictures = (await walk(process.cwd())).filter((file) => PICTURE.test(file) && !ALLOWED.has(file));
    expect(pictures).toEqual([]);
  });
});
