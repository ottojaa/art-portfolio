import { sql } from "kysely";
import type { Db } from "@/lib/db";
import { UNKNOWN_USER_HASH, verifyPassword } from "./password";
import { createSession } from "./sessions";
import { hashToken, newToken } from "./tokens";

// Repeated wrong passwords are slowed down, never locked out. Failures are counted per sign-in name and per
// "bucket": a device that has signed in to that account before is its own bucket, anything else is bucketed by
// IP address. So a stranger trying her name from elsewhere slows only themselves (and other strangers), and she
// signs in from her own devices as usual.
const FREE_FAILURES = 5;
const MAX_WAIT_SECONDS = 15 * 60;
const WINDOW_MS = 60 * 60 * 1000;
// Many failures for one name from many addresses: every unknown device then waits between attempts.
const NAME_WIDE_FAILURES = 50;
const NAME_WIDE_WAIT_SECONDS = 30;

export type SignInResult =
  | { ok: true; sessionToken: string; deviceToken: string }
  | { ok: false; reason: "wrong" }
  | { ok: false; reason: "wait"; seconds: number };

interface Attempt {
  username: string;
  password: string;
  ip: string;
  deviceToken: string | undefined;
  userAgent: string | null;
}

/** Seconds to wait after `failures` failures in a row, the last one at `last`. */
export function waitAfter(failures: number, last: Date, now: Date): number {
  if (failures < FREE_FAILURES) return 0;
  const wait = Math.min(2 ** (failures - FREE_FAILURES), MAX_WAIT_SECONDS);
  return Math.max(0, Math.ceil((last.getTime() + wait * 1000 - now.getTime()) / 1000));
}

async function failuresSinceSuccess(db: Db, username: string, bucket: string | null, now: Date) {
  let query = db
    .selectFrom("login_attempts")
    .select([sql<number>`count(*)::int`.as("count"), sql<Date | null>`max(created_at)`.as("last")])
    .where("username", "=", username)
    .where("succeeded", "=", false)
    .where("created_at", ">", new Date(now.getTime() - WINDOW_MS));
  if (bucket) {
    const lastSuccess = db
      .selectFrom("login_attempts")
      .select(sql<Date>`coalesce(max(created_at), 'epoch'::timestamptz)`.as("at"))
      .where("username", "=", username)
      .where("bucket", "=", bucket)
      .where("succeeded", "=", true);
    query = query.where("bucket", "=", bucket).where("created_at", ">", lastSuccess);
  } else {
    query = query.where("bucket", "like", "ip:%");
  }
  const row = await query.executeTakeFirstOrThrow();
  return { count: Number(row.count), last: row.last ? new Date(row.last) : null };
}

async function trustedBucket(db: Db, username: string, deviceToken: string | undefined) {
  if (!deviceToken) return null;
  const hash = hashToken(deviceToken);
  const device = await db
    .selectFrom("trusted_devices")
    .innerJoin("users", "users.id", "trusted_devices.user_id")
    .select("trusted_devices.id")
    .where("trusted_devices.token_hash", "=", hash)
    .where(sql<boolean>`lower(users.username) = ${username}`)
    .executeTakeFirst();
  return device ? `laite:${hash}` : null;
}

export async function signIn(db: Db, attempt: Attempt, now = new Date()): Promise<SignInResult> {
  const username = attempt.username.trim().toLowerCase();
  const trusted = await trustedBucket(db, username, attempt.deviceToken);
  const bucket = trusted ?? `ip:${attempt.ip}`;

  const own = await failuresSinceSuccess(db, username, bucket, now);
  let seconds = own.last ? waitAfter(own.count, own.last, now) : 0;
  if (!trusted) {
    const wide = await failuresSinceSuccess(db, username, null, now);
    if (wide.count >= NAME_WIDE_FAILURES && wide.last) {
      seconds = Math.max(seconds, Math.ceil((wide.last.getTime() + NAME_WIDE_WAIT_SECONDS * 1000 - now.getTime()) / 1000));
    }
  }
  if (seconds > 0) return { ok: false, reason: "wait", seconds };

  const user = await db
    .selectFrom("users")
    .select(["id", "password_hash"])
    .where(sql<boolean>`lower(username) = ${username}`)
    .executeTakeFirst();
  const matches = await verifyPassword(attempt.password, user?.password_hash ?? UNKNOWN_USER_HASH);

  await db.deleteFrom("login_attempts").where("created_at", "<", new Date(now.getTime() - 2 * WINDOW_MS)).execute();
  await db
    .insertInto("login_attempts")
    .values({ username, bucket, succeeded: Boolean(user && matches), created_at: now })
    .execute();
  if (!user || !matches) return { ok: false, reason: "wrong" };

  let deviceToken = attempt.deviceToken;
  if (trusted && deviceToken) {
    await db
      .updateTable("trusted_devices")
      .set({ last_used_at: now })
      .where("token_hash", "=", hashToken(deviceToken))
      .execute();
  } else {
    deviceToken = newToken();
    await db.insertInto("trusted_devices").values({ user_id: user.id, token_hash: hashToken(deviceToken) }).execute();
  }
  const sessionToken = await createSession(db, user.id, attempt.userAgent);
  return { ok: true, sessionToken, deviceToken };
}
