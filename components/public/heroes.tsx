// The six hero styles. Server-safe and pure: they draw from the block's props and the published works, so the CMS can
// draw them from unsaved settings too. The two that need script (the slideshow, Panoraama's measured shade) have
// their own client parts.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { HeroProps } from "@/blocks/hero";
import { openingName } from "@/lib/documents/content";
import { estimatedView, panoramaBackground, PANORAMA_HEIGHTS, readBanner, type PanoramaPicture } from "@/lib/heroes/readability";
import { t } from "@/lib/labels";
import { outerSize, paintingSize, sizeText } from "@/lib/public/artwork-facts";
import { pickWorks } from "@/lib/public/pick-works";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { accentOf, rgb, tone, wallFor, wallHex } from "@/lib/site/colour";
import { Picture } from "./picture";
import { Framed } from "./framed";
import { PanoramaBanner } from "./panorama-banner";
import { Slideshow } from "./slideshow";

export function HeroText({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1>{title}</h1>
      {text ? <p className="lead">{text}</p> : null}
    </>
  );
}

export function Caption({ work, extra, className = "hero-cap" }: { work: PublicArtworkCard; extra?: string; className?: string }) {
  return (
    <p className={className}>
      <Link prefetch href={`/teokset/${work.slug}`}>
        <em>{work.title}</em>
        {work.year ? `, ${work.year}` : ""}
      </Link>
      {extra ?? (work.widthCm && work.heightCm ? ` · ${sizeText(paintingSize(work))}` : "")}
    </p>
  );
}

const ratio = (w: PublicArtworkCard) => (w.picture ? w.picture.width / w.picture.height : paintingSize(w).w / paintingSize(w).h);
const outerRatio = (w: PublicArtworkCard) => {
  const o = outerSize(w);
  return o.w / o.h;
};
const colours = (w: PublicArtworkCard) => w.picture ?? { averageColour: "#8a8a8a", palette: [] };

function Art({ work, sizes, priority }: { work: PublicArtworkCard; sizes: string; priority?: boolean }) {
  return work.picture ? <Picture picture={work.picture} alt={work.title} slug={work.slug} sizes={sizes} priority={priority} /> : null;
}

/** The px of the site header over a first hero, on a computer and a phone (the readability rule needs it). */
const HEADER_PX = { wide: 76, narrow: 62 };
const rgbTriplet = (hex: string) => rgb(hex).map((x) => Math.round(x * 255)).join(" ");

/** How many works each style shows: at least (topped up with the newest), and at most. */
const HERO_WORKS: Record<HeroProps["style"], [min: number, max: number]> = {
  seina: [1, 1],
  lahikuva: [1, 1],
  ripustus: [3, 5],
  varikentta: [1, 1],
  vuorottelu: [2, 6],
  panoraama: [1, 1]
};
export const heroWorks = (hero: HeroProps, site: SiteData) => pickWorks(site, hero[hero.style].works, ...HERO_WORKS[hero.style]);

export function HeroView({ hero, site, first }: { hero: HeroProps; site: SiteData; first: boolean }): ReactNode {
  const s = hero.style;
  const works = heroWorks(hero, site);
  // Without a heading of her own the page opens with the artist's name.
  const words = ({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) => (
    <HeroText eyebrow={eyebrow} title={title.trim() || openingName(site.settings)} text={text} />
  );
  if (s === "ripustus") {
    const b = hero.ripustus;
    if (!works.length) return null;
    const wall = wallHex(b.wall, wallFor(colours(works[0]!)));
    return (
      <section className={`hero hero-ripustus tone-${tone(wall)}`} data-block="hero" style={{ "--wall": wall } as CSSProperties}>
        <div className="hr-text">
          {words(b)}
        </div>
        <div className="hr-wall">
          {works.map((w, i) => (
            <Link prefetch
              key={w.id}
              className="hr-art"
              href={`/teokset/${w.slug}`}
              title={w.title}
              style={{ "--wcm": outerSize(w).w, "--ar": outerRatio(w), "--i": i } as CSSProperties}
            >
              <Framed work={w}>
                <Art work={w} sizes="(max-width: 760px) 50vw, 30vw" priority />
              </Framed>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  if (s === "vuorottelu") {
    const b = hero.vuorottelu;
    if (!works.length) return null;
    const slides = works.map((w) => {
      const wall = wallFor(colours(w));
      return { work: w, wall, tone: tone(wall), ratio: ratio(w) };
    });
    return (
      <Slideshow slides={slides} interval={b.interval}>
        {words(b)}
      </Slideshow>
    );
  }

  if (s === "panoraama") {
    const b = hero.panoraama;
    const work = works[0];
    if (!work?.picture) return null;
    const picture: PanoramaPicture = { ...work.picture, luminance: work.picture.luminance ?? null };
    const wide = readBanner(b, picture, estimatedView(b.height, { w: 1440, h: 900 }), first ? HEADER_PX.wide : 0);
    const narrow = readBanner(b, picture, estimatedView(b.height, { w: 390, h: 844 }), first ? HEADER_PX.narrow : 0);
    const style = {
      "--bg": panoramaBackground(b.bg, picture),
      "--hh": PANORAMA_HEIGHTS[b.height],
      "--fx": `${b.focus.x}%`,
      "--fy": `${b.focus.y}%`,
      "--z": b.zoom,
      "--blur": `${b.blur}px`,
      "--con": b.contrast / 100,
      "--op": b.opacity / 100,
      "--sc-w": rgbTriplet(wide.text.tint),
      "--sa-w": wide.text.scrim.toFixed(3),
      "--ta-w": wide.header.scrim.toFixed(3),
      "--th-w": `${first ? HEADER_PX.wide : 0}px`,
      "--sc-n": rgbTriplet(narrow.text.tint),
      "--sa-n": narrow.text.scrim.toFixed(3),
      "--ta-n": narrow.header.scrim.toFixed(3),
      "--th-n": `${first ? HEADER_PX.narrow : 0}px`
    } as CSSProperties;
    return (
      <PanoramaBanner
        className={`hero hero-panoraama ink-${wide.text.ink} n-ink-${narrow.text.ink}`}
        style={style}
        settings={b}
        picture={picture}
        underHeader={first}
        ratio={wide.text.ratio}
      >
        <div className="hp-bg" aria-hidden="true" data-nomorph="">
          <Picture picture={work.picture} alt="" sizes="100vw" priority />
          <i className="hp-top" />
        </div>
        <div className="hp-text">
          <div className="hp-scrim" aria-hidden="true" />
          {words(b)}
          <Caption work={work} extra={b.zoom > 1.05 ? ` · ${t.work.detail}` : ""} />
        </div>
      </PanoramaBanner>
    );
  }

  if (s === "lahikuva") {
    const b = hero.lahikuva;
    const work = works[0];
    if (!work) return null;
    const wall = wallHex(b.wall, wallFor(colours(work)));
    return (
      <section
        className={`hero hero-lahikuva tone-${tone(wall)}`}
        data-block="hero"
        style={{ "--wall": wall, "--fx": `${b.focus.x}%`, "--fy": `${b.focus.y}%`, "--dur": `${b.duration}s`, "--ar": ratio(work) } as CSSProperties}
      >
        <div className="hl-frame">
          <Link prefetch className="hl-art" href={`/teokset/${work.slug}`} aria-label={work.title}>
            <Art work={work} sizes="(max-width: 760px) 100vw, 70vw" priority />
          </Link>
        </div>
        <div className="hl-text">
          {words(b)}
          <Caption work={work} />
        </div>
      </section>
    );
  }

  if (s === "varikentta") {
    const b = hero.varikentta;
    const work = works[0];
    if (!work) return null;
    const palette = (work.picture?.palette.length ? work.picture.palette : [accentOf(colours(work))]).slice(0, 4);
    const field = b.colour !== "auto" ? b.colour : palette[0]!;
    return (
      <section className={`hero hero-varikentta tone-${tone(field)} side-${b.side}`} data-block="hero" style={{ "--field": field } as CSSProperties}>
        <div className="hv-field">
          <div className="hv-text">
            {words(b)}
          </div>
          <div className="hv-stripes" aria-hidden="true">
            {/* Not the field's own colour: on the field it would be a gap. */}
            {palette.filter((c) => c !== field).map((c, i) => (
              <span key={i} style={{ "--c": c, "--i": i } as CSSProperties} />
            ))}
          </div>
        </div>
        <Link prefetch className="hv-art" href={`/teokset/${work.slug}`} aria-label={work.title} style={{ "--ar": outerRatio(work) } as CSSProperties}>
          <Framed work={work}>
            <Art work={work} sizes="(max-width: 760px) 90vw, 40vw" priority />
          </Framed>
        </Link>
        <Caption work={work} className="hero-cap hv-cap" />
      </section>
    );
  }

  const b = hero.seina;
  const work = works[0];
  if (!work) return null;
  const wall = wallHex(b.wall, wallFor(colours(work)));
  return (
    <section
      className={`hero hero-seina tone-${tone(wall)} text-${b.textSide}${b.eyebrow || b.text ? "" : " name-only"}${b.light ? " with-light" : ""}`}
      data-block="hero"
      style={{ "--wall": wall, "--accent": accentOf(colours(work)) } as CSSProperties}
    >
      <div className="hs-light" aria-hidden="true" />
      <Link prefetch className="hs-art" href={`/teokset/${work.slug}`} aria-label={work.title} style={{ "--ar": outerRatio(work) } as CSSProperties}>
        <Framed work={work}>
          <Art work={work} sizes="(max-width: 760px) 100vw, 60vw" priority />
        </Framed>
      </Link>
      <div className="hs-text">
        {words(b)}
        <Caption work={work} />
      </div>
    </section>
  );
}

