"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireEditor } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import type { JsonObject } from "@/lib/db/types";

const postSchema = z.object({
  title: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9-]+$/),
  status: z.enum(["draft", "published"]),
  description: z.string().optional()
});

export async function createPost(formData: FormData) {
  await requireEditor();

  const input = postSchema.parse({
    title: formData.get("title"),
    slug: formData.get("slug"),
    status: formData.get("status"),
    description: formData.get("description")
  });

  await db
    .insertInto("posts")
    .values({
      title: input.title,
      slug: input.slug,
      status: input.status,
      description: { body: input.description ?? "" }
    })
    .execute();

  revalidatePath("/");
  redirect("/admin/posts");
}

export async function updatePostStatus(formData: FormData) {
  await requireEditor();

  const id = z.string().uuid().parse(formData.get("id"));
  const status = z.enum(["draft", "published"]).parse(formData.get("status"));

  await db.updateTable("posts").set({ status, updated_at: new Date() }).where("id", "=", id).execute();
  revalidatePath("/");
}

export async function createPageBlock(formData: FormData) {
  await requireEditor();

  const pageId = z.string().uuid().parse(formData.get("pageId"));
  const type = z.enum(["hero", "text", "gallery", "banner"]).parse(formData.get("type"));
  const rawContent = z.string().default("{}").parse(formData.get("content") ?? "{}");
  const orderIndex = Number(formData.get("orderIndex") ?? 0);

  await db
    .insertInto("blocks")
    .values({
      page_id: pageId,
      type,
      order_index: Number.isFinite(orderIndex) ? orderIndex : 0,
      content: JSON.parse(rawContent) as JsonObject
    })
    .execute();

  revalidatePath("/");
  revalidatePath("/admin/pages");
}
