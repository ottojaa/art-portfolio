import { sql } from "kysely";
import { db } from "./index";

export async function getPublishedPosts() {
  return db
    .selectFrom("posts")
    .leftJoin("post_images", "post_images.post_id", "posts.id")
    .select([
      "posts.id",
      "posts.title",
      "posts.slug",
      "posts.description",
      "posts.created_at",
      sql<string | null>`min(post_images.url)`.as("cover_url")
    ])
    .where("posts.status", "=", "published")
    .groupBy(["posts.id", "posts.title", "posts.slug", "posts.description", "posts.created_at"])
    .orderBy("posts.created_at", "desc")
    .execute();
}

export async function getPostBySlug(slug: string) {
  const post = await db
    .selectFrom("posts")
    .selectAll()
    .where("slug", "=", slug)
    .where("status", "=", "published")
    .executeTakeFirst();

  if (!post) return null;

  const images = await db
    .selectFrom("post_images")
    .selectAll()
    .where("post_id", "=", post.id)
    .orderBy("order_index", "asc")
    .execute();

  return { ...post, images };
}

export async function getPageBySlug(slug: string) {
  const page = await db.selectFrom("pages").selectAll().where("slug", "=", slug).executeTakeFirst();
  if (!page) return null;

  const blocks = await db
    .selectFrom("blocks")
    .selectAll()
    .where("page_id", "=", page.id)
    .orderBy("order_index", "asc")
    .execute();

  return { ...page, blocks };
}

export async function getWishlistCounts() {
  return db
    .selectFrom("wishlists")
    .innerJoin("posts", "posts.id", "wishlists.post_id")
    .select(["posts.id", "posts.title", sql<number>`count(wishlists.id)::int`.as("wishlist_count")])
    .groupBy(["posts.id", "posts.title"])
    .orderBy("wishlist_count", "desc")
    .execute();
}
