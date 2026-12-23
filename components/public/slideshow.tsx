"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { t } from "@/lib/labels";
import { paintingSize, sizeText } from "@/lib/public/sizes";
import type { PublicArtworkCard } from "@/lib/public/types";
import { Picture } from "./picture";
import { Icon } from "./icon";
import { useReducedMotion } from "./use-reduced-motion";

export interface Slide {
  work: PublicArtworkCard;
  wall: string;
  tone: "dark" | "light";
  ratio: number;
}

/**
 * Vuorottelu: works cross-fade slowly and the wall follows each work. It pauses while the pointer or focus is on it,
 * so nobody loses the painting they were looking at, and never runs by itself with Reduce Motion.
 */
export function Slideshow({ slides, interval, children }: { slides: Slide[]; interval: number; children: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const reduced = useReducedMotion();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((n: number) => setIndex(((n % slides.length) + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    clearTimeout(timer.current);
    if (paused || held || reduced || slides.length < 2) return;
    timer.current = setTimeout(() => show(index + 1), interval * 1000);
    return () => clearTimeout(timer.current);
  }, [index, paused, held, reduced, interval, show, slides.length]);

  const current = slides[index]!;
  return (
    <section
      className={`hero hero-vuorottelu tone-${current.tone}`}
      data-block="hero"
      style={{ "--wall": current.wall } as CSSProperties}
      aria-roledescription={t.slideshow.role}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      <div className="hu-slides">
        {slides.map(({ work, tone, wall, ratio }, i) => (
          <Link prefetch
            key={work.id}
            className={`hu-slide${i === index ? " on" : ""}`}
            href={`/teokset/${work.slug}`}
            data-wall={wall}
            data-tone={tone}
            style={{ "--ar": ratio } as CSSProperties}
            aria-hidden={i !== index}
            tabIndex={i === index ? 0 : -1}
          >
            {work.picture ? <Picture picture={work.picture} alt={work.title} slug={work.slug} sizes="(max-width: 760px) 100vw, 60vw" priority={i === 0} /> : null}
            <span className="hu-cap">
              <em>{work.title}</em>
              {work.year ? `, ${work.year}` : ""}
              {work.widthCm && work.heightCm ? ` · ${sizeText(paintingSize(work))}` : ""}
            </span>
          </Link>
        ))}
      </div>
      <div className="hu-text">
        {children}
        <div className="hu-ctl">
          <button type="button" className="hu-btn" aria-label={t.work.prev} onClick={() => show(index - 1)}>
            <Icon name="prev" />
          </button>
          <span className="hu-dots">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                className={`hu-dot${i === index ? " on" : ""}`}
                aria-label={t.slideshow.slide(i + 1)}
                aria-current={i === index ? "true" : undefined}
                onClick={() => show(i)}
              />
            ))}
          </span>
          <button type="button" className="hu-btn" aria-label={t.work.next} onClick={() => show(index + 1)}>
            <Icon name="next" />
          </button>
          <button
            type="button"
            className="hu-btn hu-pause"
            aria-label={paused ? t.slideshow.play : t.slideshow.pause}
            aria-pressed={paused}
            onClick={() => setPaused(!paused)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={paused ? "M8 5l11 7-11 7z" : "M8 5v14M16 5v14"} />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
