import { publicRoute } from "@/lib/auth/guard";
import { servePicture } from "@/lib/pictures-route";

// Public address, but drafts' pictures are checked against the session inside servePicture.
export const GET = publicRoute(async (_request, context) => {
  const { rendition, file } = await context.params;
  return servePicture(rendition ?? "", file ?? "");
});

// Answered per request, from the database; never rendered at build time.
export const dynamic = "force-dynamic";
