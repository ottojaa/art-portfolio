import type { Metadata } from "next";
import { headers } from "next/headers";
import { pictureUrl } from "@/lib/pictures";
import type { PublicPicture } from "./types";

/** This site's own address, from the request (behind the proxy, from the headers it forwards). */
async function origin(): Promise<URL | undefined> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return undefined;
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  try {
    return new URL(`${proto}://${host}`);
  } catch {
    return undefined;
  }
}

/** The picture a link preview shows: the WebP closest to 1200 px wide. */
export function previewImage(picture: Pick<PublicPicture, "renditionId" | "files">) {
  const webp = picture.files.filter((f) => f.format === "webp").sort((a, b) => Math.abs(a.width - 1200) - Math.abs(b.width - 1200));
  const file = webp[0];
  return file ? { url: pictureUrl(picture.renditionId, file.file), width: file.width, height: file.height } : undefined;
}

/**
 * A page's title, description and link preview. Search visibility is decided once, in the root layout: a hidden site
 * says noindex on every page, and a preview in a chat still shows the painting.
 */
export async function pageMetadata({
  title,
  description,
  picture,
  siteName
}: {
  title?: string;
  description: string;
  picture?: Pick<PublicPicture, "renditionId" | "files"> | null;
  siteName: string;
}): Promise<Metadata> {
  const image = picture ? previewImage(picture) : undefined;
  return {
    ...(title ? { title } : {}),
    description,
    metadataBase: await origin(),
    openGraph: {
      title: title ?? siteName,
      description,
      siteName,
      locale: "fi_FI",
      type: "website",
      ...(image ? { images: [image] } : {})
    },
    twitter: { card: image ? "summary_large_image" : "summary" }
  };
}
