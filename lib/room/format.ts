import { t } from "@/lib/labels";
import type { Size } from "./layout";

const number = new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 });

/** "74 × 62 cm", with a decimal comma when there is one. */
export const sizeText = (s: Size) => t.artwork.sizeValue(number.format(s.w), number.format(s.h));

/** A prop's size as the room's list shows it: whole centimetres. */
export const dimsText = (d: { w: number; h: number; d: number }) =>
  t.room.dims(String(Math.round(d.w)), String(Math.round(d.h)), String(Math.round(d.d)));
