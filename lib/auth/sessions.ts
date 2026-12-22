import { sql } from "kysely";
import type { Db } from "@/lib/db";
import { hashPassword, verifyPassword } from "./password";
import { hashToken, newToken } from "./tokens";

export const SESSION_COOKIE = "sessio";
export const DEVICE_COOKIE = "laite";
export const SESSION_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Session {
  sessionId: string;
  userId: string;
  username: string;
}

export async function createSession(db: Db, userId: string, userAgent: string | null): Promise<string> {
  const token = newToken();
  await db
    .insertInto("sessions")
    .values({
      user_id: userId,
      token_hash: hashToken(token),
      user_agent: userAgent?.slice(0, 300) ?? null,
      expires_at: new Date(Date.now() + SESSION_DAYS * DAY_MS)
    })
    .execute();
  return token;
}

/** The session a cookie's token belongs to, if it is still valid. Use renews it: a year from the last day of use. */
export async function findSession(db: Db, token: string | undefined, now = new Date()): Promise<Session | null> {
  if (!token) return null;
  const row = await db
    .selectFrom("sessions")
    .innerJoin("users", "users.id", "sessions.user_id")
    .select(["sessions.id", "sessions.user_id", "sessions.last_used_at", "sessions.expires_at", "users.username"])
    .where("sessions.token_hash", "=", hashToken(token))
    .executeTakeFirst();
  if (!row || row.expires_at <= now) return null;
  if (now.getTime() - row.last_used_at.getTime() > DAY_MS) {
    await db
      .updateTable("sessions")
      .set({ last_used_at: now, expires_at: new Date(now.getTime() + SESSION_DAYS * DAY_MS) })
      .where("id", "=", row.id)
      .execute();
  }
  return { sessionId: row.id, userId: row.user_id, username: row.username };
}

export async function endSession(db: Db, token: string | undefined) {
  if (!token) return;
  await db.deleteFrom("sessions").where("token_hash", "=", hashToken(token)).execute();
}

/** Sets a new password. Every session ends except `keepSessionId` (the one that made the change, if any). */
export async function setPassword(db: Db, userId: string, password: string, keepSessionId?: string) {
  const passwordHash = await hashPassword(password);
  await db.transaction().execute(async (trx) => {
    await trx
      .updateTable("users")
      .set({ password_hash: passwordHash, password_changed_at: sql<Date>`now()` })
      .where("id", "=", userId)
      .execute();
    let ending = trx.deleteFrom("sessions").where("user_id", "=", userId);
    if (keepSessionId) ending = ending.where("id", "<>", keepSessionId);
    await ending.execute();
  });
}

export async function checkCurrentPassword(db: Db, userId: string, password: string) {
  const user = await db.selectFrom("users").select("password_hash").where("id", "=", userId).executeTakeFirst();
  return user ? verifyPassword(password, user.password_hash) : false;
}
