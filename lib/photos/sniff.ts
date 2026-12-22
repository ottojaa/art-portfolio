export type PhotoType = "jpeg" | "png" | "webp" | "heic";

export const extensionOf: Record<PhotoType, string> = { jpeg: "jpg", png: "png", webp: "webp", heic: "heic" };
export const mimeOf: Record<PhotoType, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic"
};

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis"]);

/** The file's real type from its first bytes; the name and the browser's claim are not trusted. */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | undefined {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(4, 8) === "ftyp") {
    const size = Math.min(new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), bytes.length);
    const brands = [ascii(8, 12)];
    for (let i = 16; i + 4 <= size; i += 4) brands.push(ascii(i, i + 4));
    if (brands.some((brand) => HEIC_BRANDS.has(brand))) return "heic";
  }
  return undefined;
}
