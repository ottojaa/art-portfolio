import { promises as fs } from "node:fs";
import path from "node:path";

export async function saveLocalUpload(file: File) {
  const uploadDir = process.env.UPLOAD_DIR ?? "public/uploads";
  const bytes = Buffer.from(await file.arrayBuffer());
  const extension = path.extname(file.name).toLowerCase();
  const filename = `${crypto.randomUUID()}${extension}`;
  const target = path.join(process.cwd(), uploadDir, filename);

  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);

  return `/${path.join(uploadDir.replace(/^public\/?/, ""), filename)}`;
}
