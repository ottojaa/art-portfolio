import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth/config";
import { db } from "@/lib/db";

const schema = z.object({
  postId: z.string().uuid()
});

export async function POST(request: Request) {
  const { postId } = schema.parse(await request.json());
  const session = await auth();
  const cookieStore = await cookies();
  const existingSessionId = cookieStore.get("wishlist_session")?.value;
  const wishlistSessionId = existingSessionId ?? crypto.randomUUID();
  const userId = session?.user?.id || null;

  let existingQuery = db
    .selectFrom("wishlists")
    .select("id")
    .where("post_id", "=", postId);

  existingQuery = userId
    ? existingQuery.where("user_id", "=", userId)
    : existingQuery.where("session_id", "=", wishlistSessionId);

  const existing = await existingQuery.executeTakeFirst();

  if (existing) {
    await db.deleteFrom("wishlists").where("id", "=", existing.id).execute();
    return NextResponse.json({ wished: false });
  }

  await db
    .insertInto("wishlists")
    .values({
      post_id: postId,
      user_id: userId,
      session_id: userId ? null : wishlistSessionId
    })
    .execute();

  const response = NextResponse.json({ wished: true });
  if (!existingSessionId && !userId) {
    response.cookies.set("wishlist_session", wishlistSessionId, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 365
    });
  }

  return response;
}
