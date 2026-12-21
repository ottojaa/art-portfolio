"use client";

import { useState, useTransition } from "react";

export function WishlistButton({ postId }: { postId: string }) {
  const [active, setActive] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggle() {
    startTransition(async () => {
      const response = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId })
      });

      if (response.ok) {
        const data = (await response.json()) as { wished: boolean };
        setActive(data.wished);
      }
    });
  }

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? "Remove from wishlist" : "Add to wishlist"}
      disabled={pending}
      onClick={toggle}
      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-ink/20 bg-paper/90 text-xl shadow-sm transition hover:bg-white disabled:opacity-60"
    >
      {active ? "♥" : "♡"}
    </button>
  );
}
