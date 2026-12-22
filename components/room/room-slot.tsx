"use client";

import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/labels";
import { sizeText } from "@/lib/room/format";
import type { Size } from "@/lib/room/layout";
import type { RoomSettings } from "@/lib/room/settings";
import { tone } from "@/lib/room/walls";
import styles from "./room-slot.module.css";

export interface RoomArtwork {
  /** Identifies the work for the visitor's "turned" choice. */
  id: string;
  title: string;
  /** The true outer size in cm: the painting with its frame and mat. */
  outerCm: Size;
  framed: boolean;
  /** Hangs either way: the room and the own-wall view can turn it. */
  turnable: boolean;
}

export interface RoomSlotProps {
  artwork: RoomArtwork;
  /** The painting as the page draws it (frame, mat and glazing included). It fills the box it is given. */
  painting: ReactNode;
  /** Her room for this work: its own, or the site's. The visitor starts from it. */
  settings: RoomSettings;
  /** The page's own wall colour, for "Sivun väri". */
  pageWall: string;
}

const Room = lazy(() => import("./room"));

/**
 * "Huoneessa" on the artwork page. The heading is part of the page; the room itself, its pictures and its code load
 * only when it comes near the screen, so it never slows the page down.
 */
export function RoomSlot(props: RoomSlotProps) {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { artwork, pageWall } = props;
  const size = sizeText(artwork.outerCm);
  const headingId = `huone-${artwork.id}`;
  const placeholder = <div className={styles.placeholder} style={{ background: pageWall }} />;
  return (
    <section ref={ref} className={styles.slot} aria-labelledby={headingId} data-tone={tone(pageWall)}>
      <header className={styles.head}>
        <h2 id={headingId}>{t.room.title}</h2>
        <p>
          {t.room.leadSize} <strong>{artwork.framed ? t.room.framed(size) : size}</strong>. {t.room.leadRest}
        </p>
      </header>
      {near ? <Suspense fallback={placeholder}><Room {...props} /></Suspense> : placeholder}
    </section>
  );
}
