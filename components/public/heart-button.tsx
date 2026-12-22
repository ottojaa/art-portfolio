"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/labels";
import { heartStore } from "./heart-store";
import { prefersReducedMotion } from "./use-reduced-motion";

const HEART_PATH = "M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.6 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.6 0 5.8 3.6 4.5 7.1-1.8 4.8-9.3 9.4-9.3 9.4z";
export function HeartIcon() {
  return (
    <svg className="heart-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={HEART_PATH} />
    </svg>
  );
}

/**
 * The heart: a family member marks interest in a work. The first time it asks their name (required, remembered on
 * this device). The page learns only whether this device has hearted the work. A failed or offline request says so
 * and changes nothing.
 */
export function HeartButton({ artworkId, title }: { artworkId: string; title: string }) {
  const [hearted, setHearted] = useState(false);
  const [busy, setBusy] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/sydan?teos=${encodeURIComponent(artworkId)}`)
      .then((response) => (response.ok ? response.json() : { hearted: [] }))
      .then((body: { hearted: string[] }) => live && setHearted(body.hearted.includes(artworkId)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [artworkId]);

  async function toggle() {
    if (busy) return;
    const give = !hearted;
    let name = heartStore.name();
    if (give && !name) {
      name = (await heartStore.askName()) ?? "";
      if (!name) return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      heartStore.toast(t.hearts.offline);
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/sydan", {
        method: give ? "POST" : "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ artworkId, name, website: "" })
      });
      if (response.status === 429) return heartStore.toast(t.hearts.tooMany);
      if (!response.ok) return heartStore.toast(t.hearts.failed);
      setHearted(give);
      const el = button.current;
      if (el) {
        // Restart the pop in place: the button keeps its focus.
        el.classList.remove("pop");
        if (give && !prefersReducedMotion()) {
          void el.offsetWidth;
          el.classList.add("pop");
        }
      }
      heartStore.toast(give ? t.hearts.toastMarked(name, title) : t.hearts.toastUnmarked(title));
    } catch {
      heartStore.toast(t.hearts.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      ref={button}
      className="heart"
      aria-pressed={hearted}
      aria-label={hearted ? t.hearts.unmarkAria(title) : t.hearts.markAria(title)}
      aria-busy={busy || undefined}
      onClick={toggle}
    >
      <HeartIcon />
      <span className="heart-label">{hearted ? t.hearts.marked : t.hearts.mark}</span>
    </button>
  );
}
