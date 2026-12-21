import { createPageBlock } from "../actions";
import { requireEditor } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPagesPage() {
  await requireEditor();
  const pages = await db.selectFrom("pages").selectAll().orderBy("slug", "asc").execute();
  const home = pages.find((page) => page.slug === "/");

  return (
    <main className="mx-auto max-w-5xl px-6 py-12 sm:px-10">
      <p className="text-sm uppercase tracking-[0.24em] text-clay">CMS</p>
      <h1 className="mt-3 font-serif text-5xl">Pages</h1>

      <div className="mt-8 grid gap-4">
        {pages.map((page) => (
          <div key={page.id} className="border border-ink/15 bg-white/60 p-5">
            <h2 className="text-xl font-medium">{page.title}</h2>
            <p className="text-sm text-ink/60">{page.slug}</p>
          </div>
        ))}
      </div>

      {home ? (
        <form action={createPageBlock} className="mt-10 grid gap-4 border-t border-ink/10 pt-8">
          <h2 className="font-serif text-3xl">Add home block</h2>
          <input type="hidden" name="pageId" value={home.id} />
          <select name="type" className="border border-ink/20 bg-white px-3 py-2">
            <option value="hero">Hero</option>
            <option value="text">Text</option>
            <option value="gallery">Gallery</option>
            <option value="banner">Banner</option>
          </select>
          <input name="orderIndex" type="number" defaultValue={1} className="border border-ink/20 bg-white px-3 py-2" />
          <textarea
            name="content"
            defaultValue={'{"title":"New block","body":"Write something here."}'}
            className="min-h-40 border border-ink/20 bg-white px-3 py-2 font-mono text-sm"
          />
          <button className="w-fit bg-ink px-4 py-3 text-paper" type="submit">
            Add block
          </button>
        </form>
      ) : null}
    </main>
  );
}
