// A painting's size and how it is written. Apart from artwork-facts.ts because the public pages' own scripts (the
// viewer, the slideshow) need only this: a module is sent to the browser whole when the CMS's frame uses all of it.
import { t } from "@/lib/labels";

export interface Size {
  w: number;
  h: number;
}

/** The painting's size, or a stand-in square when she hasn't given one (drafts only; published works have one). */
export const paintingSize = (work: { widthCm: number | null; heightCm: number | null }): Size => ({
  w: work.widthCm ?? 60,
  h: work.heightCm ?? 60
});

const number = new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 });
export const cm = (value: number) => number.format(value);
export const sizeText = (s: Size) => t.artwork.sizeValue(cm(s.w), cm(s.h));
