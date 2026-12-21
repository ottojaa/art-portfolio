import { createPost, updatePostStatus } from "../actions";
import { requireEditor } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPostsPage() {
  await requireEditor();
  const posts = await db.selectFrom("posts").selectAll().orderBy("created_at", "desc").execute();

  return (
    <main className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:px-10 lg:grid-cols-[1fr_22rem]">
      <section>
        <p className="text-sm uppercase tracking-[0.24em] text-clay">CMS</p>
        <h1 className="mt-3 font-serif text-5xl">Posts</h1>
        <div className="mt-8 divide-y divide-ink/10 border-y border-ink/10">
          {posts.map((post) => (
            <div key={post.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div>
                <h2 className="text-xl font-medium">{post.title}</h2>
                <p className="text-sm text-ink/60">/{post.slug}</p>
              </div>
              <form action={updatePostStatus} className="flex items-center gap-2">
                <input type="hidden" name="id" value={post.id} />
                <select name="status" defaultValue={post.status} className="border border-ink/20 bg-white px-3 py-2">
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
                <button className="bg-ink px-4 py-2 text-paper" type="submit">
                  Save
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <aside>
        <h2 className="font-serif text-3xl">New post</h2>
        <form action={createPost} className="mt-5 grid gap-4">
          <input name="title" placeholder="Title" className="border border-ink/20 bg-white px-3 py-2" required />
          <input name="slug" placeholder="slug-with-dashes" className="border border-ink/20 bg-white px-3 py-2" required />
          <textarea name="description" placeholder="Short description" className="min-h-28 border border-ink/20 bg-white px-3 py-2" />
          <select name="status" defaultValue="draft" className="border border-ink/20 bg-white px-3 py-2">
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
          <button className="bg-ink px-4 py-3 text-paper" type="submit">
            Create
          </button>
        </form>
      </aside>
    </main>
  );
}
