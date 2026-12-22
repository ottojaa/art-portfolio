"use client";

import type { CSSProperties, ReactNode } from "react";
import type { ViewerEntry } from "@/lib/public/queries";
import { openViewer } from "./viewer";

/** A button that opens the painting in the full-screen viewer, growing out of the painting on the page. */
export function ViewButton({
  entry,
  className,
  style,
  label,
  children
}: {
  entry: ViewerEntry;
  className: string;
  style?: CSSProperties;
  label?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      style={style}
      aria-label={label}
      onClick={(event) => {
        const scope = event.currentTarget.closest("[data-view-scope]") ?? document;
        const origin = scope.querySelector<HTMLElement>(`img.art[data-slug="${CSS.escape(entry.slug)}"]`) ?? document.querySelector<HTMLElement>(`.work-wall img.art[data-slug="${CSS.escape(entry.slug)}"]`);
        openViewer(entry, origin);
      }}
    >
      {children}
    </button>
  );
}
