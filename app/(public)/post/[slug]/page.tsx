import { notFound } from "next/navigation";
import { WishlistButton } from "@/components/gallery/WishlistButton";
import { getPostBySlug } from "@/lib/db/queries";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export default async function PostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) notFound();

  return (
    <main className="mx-auto max-w-6xl px-6 py-12 sm:px-10">
      <div className="mb-8 flex items-start justify-between gap-6">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-clay">Artwork</p>
          <h1 className="mt-3 font-serif text-5xl leading-tight">{post.title}</h1>
        </div>
        <WishlistButton postId={post.id} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {post.images.map((image) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={image.id} src={image.url} alt={image.alt_text} className="w-full bg-stone-200 object-cover" />
        ))}
      </div>
    </main>
  );
}
