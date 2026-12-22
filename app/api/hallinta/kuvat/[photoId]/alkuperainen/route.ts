import { cmsRoute } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { originalPreview } from "@/lib/photos/original-preview";

/** The original photo as it is seen, smaller, for placing the corners in the crop step. Only for her session. */
export const GET = cmsRoute(async (_request, context) => {
  const { photoId } = await context.params;
  const jpeg = await originalPreview(db(), photoId ?? "");
  if (!jpeg) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" }
  });
});
