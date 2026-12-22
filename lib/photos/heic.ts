import { deflateSync, crc32 } from "node:zlib";
import decodeHeic from "heic-decode";

// sharp's prebuilt libvips reads AVIF but not HEIC (HEVC), so HEIC goes through libheif compiled to WebAssembly.
// libheif applies the file's rotation and mirroring. It doesn't apply the colour profile, so the profile is read
// from the file's `colr` box and attached to a lossless PNG, which sharp then converts to sRGB like any photo.

interface Box {
  type: string;
  start: number;
  end: number;
}

function* boxes(bytes: Uint8Array, start: number, end: number): Generator<Box> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    let header = 8;
    if (size === 1 && at + 16 <= end) {
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) return;
    yield { type, start: at + header, end: at + size };
    at += size;
  }
}

function child(bytes: Uint8Array, parent: Box | { start: number; end: number }, type: string, skip = 0) {
  for (const box of boxes(bytes, parent.start + skip, parent.end)) if (box.type === type) return box;
  return undefined;
}

/** The ICC profile stored in a HEIF file's item properties, if any. */
export function heicIccProfile(bytes: Uint8Array): Uint8Array | undefined {
  const meta = child(bytes, { start: 0, end: bytes.length }, "meta");
  if (!meta) return undefined;
  // `meta` is a full box: 4 bytes of version and flags before its children.
  const ipco = (() => {
    const iprp = child(bytes, meta, "iprp", 4);
    return iprp && child(bytes, iprp, "ipco");
  })();
  if (!ipco) return undefined;
  for (const box of boxes(bytes, ipco.start, ipco.end)) {
    if (box.type !== "colr") continue;
    const kind = String.fromCharCode(...bytes.subarray(box.start, box.start + 4));
    if (kind === "prof" || kind === "rICC") return bytes.subarray(box.start + 4, box.end);
  }
  return undefined;
}

function pngChunk(type: string, data: Uint8Array) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

/** Puts an ICC profile into a PNG (an `iCCP` chunk right after `IHDR`). */
export function withIccChunk(png: Buffer, icc: Uint8Array): Buffer {
  const ihdrEnd = 8 + 8 + png.readUInt32BE(8) + 4;
  const iccp = pngChunk("iCCP", Buffer.concat([Buffer.from("icc\0\0", "latin1"), deflateSync(icc)]));
  return Buffer.concat([png.subarray(0, ihdrEnd), iccp, png.subarray(ihdrEnd)]);
}

export async function decodeHeicPixels(bytes: Uint8Array) {
  const image = await decodeHeic({ buffer: bytes });
  return { width: image.width, height: image.height, data: Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength) };
}
