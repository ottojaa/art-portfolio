import Link from "next/link";
import { t } from "@/lib/labels";

export const metadata = { title: t.site.notFoundTab };

export default function NotFound() {
  return (
    <section className="p-missing">
      <h1>{t.site.notFoundTitle}</h1>
      <p>{t.site.notFoundText}</p>
      <p className="actions-row">
        <Link href="/">{t.site.backHome}</Link>
        <Link href="/teokset">{t.site.allWorks}</Link>
      </p>
    </section>
  );
}
