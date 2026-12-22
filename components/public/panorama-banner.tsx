"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { readBanner, type PanoramaPicture, type PanoramaSettings } from "@/lib/heroes/readability";
import { rgb } from "@/lib/site/colour";

const triplet = (hex: string) => rgb(hex).map((x) => Math.round(x * 255)).join(" ");

/**
 * Panoraama's banner. The server draws it with the readability rule's estimate for a phone and a computer; once it
 * is on screen this measures where the text and the site header really are and sets the shade and text colour from
 * that, and again whenever the banner changes size.
 */
export function PanoramaBanner({
  className,
  style,
  settings,
  picture,
  underHeader,
  ratio,
  children
}: {
  className: string;
  style: CSSProperties;
  settings: PanoramaSettings;
  picture: PanoramaPicture;
  underHeader: boolean;
  ratio: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const refine = () => {
      const banner = el.getBoundingClientRect();
      const text = el.querySelector(".hp-text")?.getBoundingClientRect();
      if (!text || !banner.width || !banner.height) return;
      const header = underHeader ? (document.querySelector(".site-head")?.getBoundingClientRect().height ?? 0) : 0;
      const box: [number, number, number, number] = [
        (text.left - banner.left) / banner.width,
        (text.right - banner.left) / banner.width,
        (text.top - banner.top) / banner.height,
        (text.bottom - banner.top) / banner.height
      ];
      const r = readBanner(settings, picture, { w: banner.width, h: banner.height, box }, header);
      el.classList.remove("ink-light", "ink-dark", "n-ink-light", "n-ink-dark");
      el.classList.add(`ink-${r.text.ink}`, `n-ink-${r.text.ink}`);
      el.style.setProperty("--sc", triplet(r.text.tint));
      el.style.setProperty("--sa", r.text.scrim.toFixed(3));
      el.style.setProperty("--ta", r.header.scrim.toFixed(3));
      el.style.setProperty("--th", `${Math.round(header)}px`);
      el.dataset.ratio = r.text.ratio.toFixed(2);
      el.dataset.headRatio = r.header.ratio.toFixed(2);
    };
    refine();
    const observer = new ResizeObserver(refine);
    observer.observe(el);
    return () => observer.disconnect();
  }, [settings, picture, underHeader]);
  return (
    <section ref={ref} className={className} style={style} data-block="hero" data-ratio={ratio.toFixed(2)}>
      {children}
    </section>
  );
}
