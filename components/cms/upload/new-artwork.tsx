"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createDraftsAction } from "@/app/hallinta/_actions/artworks";
import { t } from "@/lib/labels";
import { Picker } from "./picker";
import { useUploads } from "./upload-queue";

/** Adding a work starts from its picture: each picked photo becomes a draft of its own, and uploads at once. */
export function NewArtwork() {
  const router = useRouter();
  const { add } = useUploads();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState(false);

  async function start(files: File[]) {
    setWorking(true);
    setProblem(false);
    const ids = await createDraftsAction(files.length).catch(() => null);
    if (!ids) {
      setWorking(false);
      setProblem(true);
      return;
    }
    ids.forEach((id, i) => add(id, [files[i]!]));
    router.push(ids.length === 1 ? `/hallinta/teokset/${ids[0]}` : "/hallinta/teokset?viesti=luonnokset");
  }

  return (
    <>
      {working ? <p aria-live="polite">{t.studio.upload.creating}</p> : <Picker onFiles={start} />}
      {problem ? (
        <p role="alert" className="alert">
          {t.studio.upload.offline}
        </p>
      ) : null}
    </>
  );
}
