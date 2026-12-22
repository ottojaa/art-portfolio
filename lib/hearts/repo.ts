import type { Db } from "@/lib/db";
import { hashToken } from "@/lib/auth/tokens";

export const HEART_COOKIE = "sydan";
export { MAX_NAME_LENGTH } from "./limits";

/** Only published works can be hearted; anything else is "not found" to the public side. */
async function isPublic(db: Db, artworkId: string) {
  const row = await db
    .selectFrom("artworks")
    .select("id")
    .where("id", "=", artworkId)
    .where("status", "=", "published")
    .where("deleted_at", "is", null)
    .executeTakeFirst();
  return Boolean(row);
}

export async function giveHeart(db: Db, artworkId: string, deviceToken: string, name: string): Promise<boolean> {
  if (!(await isPublic(db, artworkId))) return false;
  await db
    .insertInto("hearts")
    .values({ artwork_id: artworkId, device_hash: hashToken(deviceToken), name })
    .onConflict((oc) => oc.columns(["artwork_id", "device_hash"]).doUpdateSet({ name }))
    .execute();
  return true;
}

export async function takeHeartBack(db: Db, artworkId: string, deviceToken: string) {
  await db
    .deleteFrom("hearts")
    .where("artwork_id", "=", artworkId)
    .where("device_hash", "=", hashToken(deviceToken))
    .execute();
}

/** Which of these published works this device has hearted. The one thing the public side can learn. */
export async function heartedByDevice(db: Db, deviceToken: string | undefined, artworkIds: string[]): Promise<string[]> {
  if (!deviceToken || artworkIds.length === 0) return [];
  const rows = await db
    .selectFrom("hearts")
    .innerJoin("artworks", "artworks.id", "hearts.artwork_id")
    .select("hearts.artwork_id")
    .where("hearts.device_hash", "=", hashToken(deviceToken))
    .where("hearts.artwork_id", "in", artworkIds)
    .where("artworks.status", "=", "published")
    .where("artworks.deleted_at", "is", null)
    .execute();
  return rows.map((row) => row.artwork_id);
}

/** For the CMS: who wants what, newest first, and which are new since she last looked. */
export async function listHeartsForCms(db: Db, userId: string) {
  const user = await db.selectFrom("users").select("hearts_seen_at").where("id", "=", userId).executeTakeFirstOrThrow();
  const hearts = await db
    .selectFrom("hearts")
    .innerJoin("artworks", "artworks.id", "hearts.artwork_id")
    .select(["hearts.id", "hearts.name", "hearts.created_at", "artworks.id as artwork_id", "artworks.title", "artworks.given", "artworks.given_to"])
    .orderBy("hearts.created_at", "desc")
    .execute();
  return hearts.map((heart) => ({ ...heart, isNew: heart.created_at > user.hearts_seen_at }));
}

export async function markHeartsSeen(db: Db, userId: string) {
  await db.updateTable("users").set({ hearts_seen_at: new Date() }).where("id", "=", userId).execute();
}
