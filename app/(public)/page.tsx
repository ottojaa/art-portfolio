import Link from "next/link";
import { BlockRenderer } from "@/components/blocks/BlockRenderer";
import { getPageBySlug, getPublishedPosts } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [page, posts] = await Promise.all([getPageBySlug("/"), getPublishedPosts()]);

  return (
    <main>
      {page?.blocks.length ? (
        page.blocks.map((block) => <BlockRenderer key={block.id} block={block} />)
      ) : (
        <section className="mx-auto max-w-6xl px-6 py-20 sm:px-10">
          <p className="text-sm uppercase tracking-[0.24em] text-clay">Portfolio</p>
          <h1 className="mt-4 max-w-3xl font-serif text-6xl leading-tight">Selected works and studio notes</h1>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
        <div className="mb-8 flex items-end justify-between gap-6">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-lake">Gallery</p>
            <h2 className="mt-2 font-serif text-4xl">Recent artworks</h2>
          </div>
          <Link href="/admin" className="text-sm uppercase tracking-[0.18em] text-ink/70 hover:text-ink">
            Admin
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <Link key={post.id} href={`/post/${post.slug}`} className="group">
              <div className="aspect-[4/5] overflow-hidden bg-stone-200">
                {post.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.cover_url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : null}
              </div>
              <h3 className="mt-3 text-xl font-medium">{post.title}</h3>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
