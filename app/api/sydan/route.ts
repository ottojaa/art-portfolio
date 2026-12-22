import { publicRoute } from "@/lib/auth/guard";
import { changeHeart, heartStatus } from "@/lib/hearts/api";

export const GET = publicRoute((request) => heartStatus(request));
export const POST = publicRoute((request) => changeHeart(request, true));
export const DELETE = publicRoute((request) => changeHeart(request, false));

// Answered per request, from the database; never rendered at build time.
export const dynamic = "force-dynamic";
