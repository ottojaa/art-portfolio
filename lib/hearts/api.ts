// The public heart API, apart from the route file so tests can call it directly.
import { cookies } from "next/headers";
import { z } from "zod";
import { newToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { clientIp, isProduction, isSameOrigin } from "@/lib/request";
import { createRateLimiter } from "./rate-limit";
import { HEART_COOKIE, MAX_NAME_LENGTH, giveHeart, heartedByDevice, takeHeartBack } from "./repo";

const limiter = createRateLimiter({ limit: 30, windowMs: 10 * 60 * 1000 });
const YEAR_SECONDS = 365 * 24 * 60 * 60;
const uuid = z.uuid();

const body = z.object({
  artworkId: uuid,
  name: z.string().trim().max(MAX_NAME_LENGTH).default(""),
  // The honeypot: a field people never see. Anything in it means a bot.
  website: z.string().max(500).default("")
});

const noStore = { "cache-control": "no-store" };

/** Which of the given works this device has hearted. Nothing else: no names, no counts. */
export async function heartStatus(request: Request) {
  const ids = (new URL(request.url).searchParams.get("teos") ?? "").split(",").filter((id) => uuid.safeParse(id).success).slice(0, 200);
  const token = (await cookies()).get(HEART_COOKIE)?.value;
  return Response.json({ hearted: await heartedByDevice(db(), token, ids) }, { headers: noStore });
}

export async function changeHeart(request: Request, give: boolean) {
  if (!isSameOrigin(request)) return Response.json({ error: "forbidden" }, { status: 403, headers: noStore });
  const jar = await cookies();
  const existing = jar.get(HEART_COOKIE)?.value;
  const ip = clientIp(request.headers);
  if (!limiter.allow(`ip:${ip}`) || (existing && !limiter.allow(`device:${existing}`))) {
    return Response.json({ error: "too-many" }, { status: 429, headers: noStore });
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  const { artworkId, name, website } = parsed.data;

  if (!give) {
    if (existing) await takeHeartBack(db(), artworkId, existing);
    return Response.json({ hearted: false }, { headers: noStore });
  }
  if (!name) return Response.json({ error: "name" }, { status: 400, headers: noStore });
  // A bot gets the answer it expects, and nothing is stored.
  if (website) return Response.json({ hearted: true }, { headers: noStore });

  const token = existing ?? newToken();
  if (!(await giveHeart(db(), artworkId, token, name))) {
    return Response.json({ error: "not-found" }, { status: 404, headers: noStore });
  }
  if (!existing) {
    jar.set(HEART_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: isProduction(), maxAge: YEAR_SECONDS, path: "/" });
  }
  return Response.json({ hearted: true }, { headers: noStore });
}
