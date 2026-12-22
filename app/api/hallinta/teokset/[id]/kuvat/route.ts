import { cmsRoute } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { MAX_UPLOAD_BYTES, PhotoError } from "@/lib/photos/errors";
import { addPhoto, parseCorners } from "@/lib/photos/pipeline";

/**
 * Uploads a photo to an artwork. A plain form gets sent back to the artwork page with the outcome; a script that
 * asks for JSON gets JSON (the CMS uploader). Errors carry a Finnish message. The uploader sends a key with each
 * upload ("avain"), so sending it again after a lost answer returns the photo already stored.
 */
export const POST = cmsRoute(async (request, context) => {
  const { id } = await context.params;
  const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");
  const respond = (outcome: { error?: PhotoError["code"]; warnings?: string[]; photoId?: string }) => {
    if (wantsJson) {
      return outcome.error
        ? Response.json({ error: outcome.error, message: t.photo.errors[outcome.error] }, { status: 400 })
        : Response.json({ photoId: outcome.photoId, warnings: outcome.warnings ?? [] });
    }
    const query = outcome.error
      ? `?virhe=${outcome.error}`
      : `?viesti=kuva${(outcome.warnings ?? []).map((w) => `&varoitus=${w}`).join("")}`;
    return new Response(null, { status: 303, headers: { location: `/hallinta/teokset/${id}${query}` } });
  };

  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 1024 * 1024) return respond({ error: "koko" });
  const form = await request.formData().catch(() => null);
  const file = form?.get("kuva");
  if (!form || !(file instanceof File) || file.size === 0) return respond({ error: "tyhja" });
  const corners = parseCorners(["tl", "tr", "br", "bl"].map((corner) => form.get(corner)?.toString()));
  if (corners === "invalid") return respond({ error: "kulmat" });

  try {
    const result = await addPhoto(db(), {
      artworkId: id ?? "",
      bytes: Buffer.from(await file.arrayBuffer()),
      filename: file.name,
      corners,
      clientKey: form.get("avain")?.toString()
    });
    return respond({ photoId: result.photoId, warnings: result.warnings });
  } catch (error) {
    if (error instanceof PhotoError) {
      if (error.code === "tuntematon") console.error("Photo upload failed", error.cause);
      return respond({ error: error.code });
    }
    throw error;
  }
});
