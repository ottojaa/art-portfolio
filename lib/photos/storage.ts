import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

// The storage folder holds the originals (kept byte for byte, never changed) and the web pictures made from them.
// It is never served as a whole: pictures go out through app/kuvat, which checks who may see them.
export function storageRoot(): string {
  // turbopackIgnore: the storage folder is data, not code to bundle with the server.
  return path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? path.join(process.cwd(), ".data", "storage"));
}

const inside = (...parts: string[]) => path.join(/* turbopackIgnore: true */ storageRoot(), ...parts);
export const originalPath = (relative: string) => inside(relative);
export const renditionDir = (renditionId: string) => inside("renditions", renditionId);

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** A fresh folder under storage/tmp, on the same disk as the final places so that moving is a rename. */
export async function makeTempDir(): Promise<string> {
  const dir = inside("tmp", randomUUID());
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/**
 * Writes an original once: to a temporary file, flushed to disk, then linked into place. Linking fails if the
 * name exists, so an original can never be overwritten. The file is made read-only.
 */
export async function writeOriginal(photoId: string, extension: string, bytes: Uint8Array): Promise<string> {
  const relative = path.join("originals", photoId, `original.${extension}`);
  const tmp = await makeTempDir();
  const staged = path.join(tmp, "original");
  try {
    const handle = await fs.open(staged, "wx", 0o444);
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.mkdir(path.dirname(inside(relative)), { recursive: true });
    await fs.link(staged, inside(relative));
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
  return relative;
}

/** Undoes `writeOriginal` for an upload that failed before anything referred to it. */
export async function removeUnreferencedOriginal(relative: string) {
  await fs.chmod(inside(relative), 0o644).catch(() => {});
  await fs.rm(path.dirname(inside(relative)), { recursive: true, force: true });
}

export async function readOriginal(relative: string): Promise<Buffer> {
  return fs.readFile(inside(relative));
}
