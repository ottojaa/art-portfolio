"use client";

import Link from "next/link";
import { t } from "@/lib/labels";

/** Whether the step before this one in the tab's history is a page of the site (a browser that can't tell says no). */
function cameFromSite() {
  const nav = (window as { navigation?: { currentEntry: { index: number } | null; entries(): { url: string | null }[] } }).navigation;
  const before = nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1]?.url : null;
  return !!before && !new URL(before).pathname.startsWith("/hallinta");
}

/** Back to where the visitor came from, at the same place on that page; to all the works if they came from elsewhere. */
export function BackLink() {
  return (
    <Link
      prefetch
      className="work-back"
      href="/teokset"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || !cameFromSite()) return;
        event.preventDefault();
        history.back();
      }}
    >
      <span aria-hidden="true">←</span> {t.work.back}
    </Link>
  );
}
