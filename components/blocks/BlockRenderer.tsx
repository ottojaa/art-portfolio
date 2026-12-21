import Image from "next/image";
import Link from "next/link";
import type { Block } from "@/lib/db/types";

type Content = Record<string, unknown>;

function text(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function HeroBlock({ content }: { content: Content }) {
  const image = text(content.image);

  return (
    <section className="relative min-h-[72vh] overflow-hidden bg-ink text-paper">
      {image ? (
        <Image src={image} alt="" fill priority className="object-cover opacity-75" sizes="100vw" />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-r from-ink/75 via-ink/30 to-transparent" />
      <div className="relative flex min-h-[72vh] max-w-6xl flex-col justify-end px-6 pb-16 pt-24 sm:px-10 lg:mx-auto">
        <p className="mb-4 text-sm uppercase tracking-[0.24em] text-paper/75">Portfolio</p>
        <h1 className="max-w-3xl font-serif text-5xl leading-tight sm:text-7xl">{text(content.title, "Art Portfolio")}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-paper/82">{text(content.subtitle)}</p>
      </div>
    </section>
  );
}

function TextBlock({ content }: { content: Content }) {
  return (
    <section className="mx-auto max-w-4xl px-6 py-16 sm:px-10">
      <div className="prose-art text-lg">{text(content.body)}</div>
    </section>
  );
}

function GalleryBlock({ content }: { content: Content }) {
  const items = Array.isArray(content.items) ? content.items : [];

  return (
    <section className="mx-auto grid max-w-6xl gap-5 px-6 py-16 sm:grid-cols-2 sm:px-10 lg:grid-cols-3">
      {items.map((item, index) => {
        const entry = item as Content;
        return (
          <Link key={`${text(entry.slug)}-${index}`} href={`/post/${text(entry.slug)}`} className="group block">
            <div className="relative aspect-[4/5] overflow-hidden bg-stone-200">
              <Image
                src={text(entry.image)}
                alt={text(entry.title)}
                fill
                className="object-cover transition duration-500 group-hover:scale-105"
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              />
            </div>
            <h2 className="mt-3 text-lg font-medium">{text(entry.title)}</h2>
          </Link>
        );
      })}
    </section>
  );
}

function BannerBlock({ content }: { content: Content }) {
  return (
    <section className="bg-moss px-6 py-12 text-paper sm:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-3xl font-serif text-3xl">{text(content.title)}</p>
        {text(content.href) ? (
          <Link className="w-fit border border-paper/60 px-4 py-2 text-sm uppercase tracking-[0.18em]" href={text(content.href)}>
            {text(content.label, "View")}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

export function BlockRenderer({ block }: { block: Block }) {
  const content = block.content as Content;

  switch (block.type) {
    case "hero":
      return <HeroBlock content={content} />;
    case "text":
      return <TextBlock content={content} />;
    case "gallery":
      return <GalleryBlock content={content} />;
    case "banner":
      return <BannerBlock content={content} />;
    default:
      return null;
  }
}
