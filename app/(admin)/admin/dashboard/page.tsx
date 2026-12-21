import { requireEditor } from "@/lib/auth/guards";
import { getWishlistCounts } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  await requireEditor();
  const counts = await getWishlistCounts();

  return (
    <main className="mx-auto max-w-5xl px-6 py-12 sm:px-10">
      <p className="text-sm uppercase tracking-[0.24em] text-clay">Insights</p>
      <h1 className="mt-3 font-serif text-5xl">Wishlist activity</h1>
      <div className="mt-8 divide-y divide-ink/10 border-y border-ink/10">
        {counts.map((row) => (
          <div key={row.id} className="flex items-center justify-between py-4">
            <span>{row.title}</span>
            <strong>{row.wishlist_count}</strong>
          </div>
        ))}
      </div>
    </main>
  );
}
