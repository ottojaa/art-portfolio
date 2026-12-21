import { NextResponse } from "next/server";
import { requireEditor } from "@/lib/auth/guards";
import { saveLocalUpload } from "@/lib/storage/local";

export async function POST(request: Request) {
  await requireEditor();

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const url = await saveLocalUpload(file);
  return NextResponse.json({ url });
}
