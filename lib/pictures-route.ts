import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { currentSession } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { renditionDir } from "@/lib/photos/storage";
import { pictureAccess } from "@/lib/public/queries";

const TYPES = { avif: "image/avif", webp: "image/webp" } as const;

/**
 * Serves a web picture. A published work's pictures are public and cached for a year (the address changes when
 * the picture does); a cache in front of the site keeps them an hour, so a work she hides goes from there too.
 * Pictures of drafts, hidden or binned works go only to a signed-in session.
 */
export async function servePicture(renditionId: string, file: string): Promise<Response> {
  if (!z.uuid().safeParse(renditionId).success) return new Response(null, { status: 404 });
  const found = await pictureAccess(db(), renditionId, file);
  if (found.access === "none") return new Response(null, { status: 404 });
  if (found.access === "private" && !(await currentSession())) return new Response(null, { status: 404 });
  const bytes = await fs.readFile(path.join(renditionDir(renditionId), found.file.file)).catch(() => null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": TYPES[found.file.format],
      "content-length": String(bytes.length),
      "cache-control": found.access === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
      ...(found.access === "public" ? { "cdn-cache-control": "public, max-age=3600" } : {}),
      "x-content-type-options": "nosniff"
    }
  });
}
