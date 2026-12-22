import { t } from "@/lib/labels";

const number = new Intl.NumberFormat("fi-FI", { maximumFractionDigits: 1 });

export const formatSize = (widthCm: number, heightCm: number) =>
  t.artwork.sizeValue(number.format(widthCm), number.format(heightCm));

export const formatDateTime = (date: Date) =>
  new Intl.DateTimeFormat("fi-FI", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Helsinki" }).format(date);
