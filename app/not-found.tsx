import Link from "next/link";
import { t } from "@/lib/labels";

export const metadata = { title: t.site.notFoundTab };

// Outside the site's pages (its own 404 is in app/(public)/not-found.tsx): plain, with the way back.
export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", gap: 16, textAlign: "center", background: "#f3f1ec", color: "#1f1d1a" }}>
      <h1 style={{ fontFamily: "var(--font-serif)", fontWeight: 400, fontSize: 48, margin: 0 }}>{t.site.notFoundTitle}</h1>
      <p style={{ margin: 0 }}>{t.site.notFoundText}</p>
      <p style={{ margin: 0 }}>
        <Link href="/">{t.site.backHome}</Link>
      </p>
    </main>
  );
}
