"use client";

import Link from "next/link";
import { t } from "@/lib/labels";

export default function PublicError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="p-missing">
      <h1>{t.site.errorTitle}</h1>
      <p>{t.site.errorText}</p>
      <p className="actions-row">
        <button type="button" onClick={reset}>
          {t.site.tryAgain}
        </button>
        <Link href="/">{t.site.backHome}</Link>
      </p>
    </section>
  );
}
