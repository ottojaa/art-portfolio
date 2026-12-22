"use client";

// What the pages do as they scroll: blocks and paintings rise into view once, and in Valo the page's light takes the
// colour of the painting (or block) in the middle of the screen, or of the one open in the viewer.
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const AMB = "[data-amb], [data-amb-fixed]";
const ambOf = (el: HTMLElement) => el.closest<HTMLElement>("[data-amb-fixed]")?.dataset.ambFixed ?? el.dataset.amb ?? el.dataset.ambFixed;

export function SiteEffects() {
  const path = usePathname();

  // Reveals: everything marked [data-reveal] in the page, including what arrives later.
  useEffect(() => {
    const main = document.querySelector(".site-main");
    if (!main) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    const observe = () => main.querySelectorAll("[data-reveal]:not(.in):not([data-seen])").forEach((el) => io.observe(el));
    observe();
    const mo = new MutationObserver(observe);
    mo.observe(main, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  // Valo's light.
  useEffect(() => {
    const site = document.querySelector<HTMLElement>(".site");
    const main = document.querySelector<HTMLElement>(".site-main");
    if (!site || !main || site.dataset.ver !== "valo") return;
    let viewing: string | null = null;
    const set = (c: string | undefined) => c && site.style.setProperty("--amb", c);
    const now = () => {
      if (viewing) return set(viewing);
      const els = [...main.querySelectorAll<HTMLElement>(AMB)];
      const mid = innerHeight / 2;
      const at =
        els.find((e) => {
          const r = e.getBoundingClientRect();
          return r.top <= mid && r.bottom >= mid;
        }) ?? els[0];
      if (at) set(ambOf(at));
    };
    now();
    const io = new IntersectionObserver((entries) => entries.forEach((e) => !viewing && e.isIntersecting && set(ambOf(e.target as HTMLElement))), {
      rootMargin: "-40% 0px -40% 0px"
    });
    main.querySelectorAll(AMB).forEach((el) => io.observe(el));
    const onLoad = (e: Event) => {
      viewing = (e as CustomEvent<{ tint: string }>).detail.tint;
      now();
    };
    const onClose = () => {
      viewing = null;
      now();
    };
    document.addEventListener("viewer:load", onLoad);
    document.addEventListener("viewer:close", onClose);
    return () => {
      io.disconnect();
      document.removeEventListener("viewer:load", onLoad);
      document.removeEventListener("viewer:close", onClose);
    };
  }, [path]);

  return null;
}
