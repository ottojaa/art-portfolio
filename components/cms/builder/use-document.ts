"use client";

// A page's or the look's draft in an editor: saved by itself through the artworks' autosave (the same device copy,
// second-window and lost-connection handling), with undo and redo, publishing and versions on top.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { publishDocumentsAction, saveDocumentAction } from "@/app/hallinta/_actions/documents";
import { te } from "@/lib/labels";
import { useAutosave } from "../editor/use-autosave";
import type { VersionEntry } from "./editor-shell";
import { useHistory } from "./use-history";

const b = te.builder;

export function useDocumentDraft<V>({ id, revision, draft, published, parse }: { id: string; revision: number; draft: V; published: V | null; parse: (value: unknown) => V }) {
  const router = useRouter();
  const form = useAutosave<V>({
    key: `sivu:${id}`,
    serverRevision: revision,
    serverValues: draft,
    save: (base, values, force) => saveDocumentAction(id, base, values, force)
  });
  const history = useHistory(form.values, form.setValues);
  // What is public now: as the server said, or as she just published it here.
  const [live, setLive] = useState<{ from: V | null; content: V | null }>({ from: published, content: published });
  const publishedNow = live.from === published ? live.content : published;
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "problem" } | null>(null);
  const [looking, setLooking] = useState<VersionEntry | null>(null);
  const [busy, setBusy] = useState(false);

  /** Saves what is waiting, then publishes this draft (and any others given). True if it went public. */
  async function publish(others: { id: string; revision: number }[] = []) {
    setBusy(true);
    setMessage(null);
    const saved = await form.flush();
    if (!saved) {
      setBusy(false);
      setMessage({ text: b.publish.notSaved, tone: "problem" });
      return false;
    }
    const result = await publishDocumentsAction([{ id, revision: form.revision() }, ...others]);
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: b.publish.conflict, tone: "problem" });
      return false;
    }
    setLive({ from: published, content: form.values });
    setMessage({ text: b.publish.done, tone: "ok" });
    router.refresh();
    return true;
  }

  /** An earlier version becomes the draft: an undoable step, saved like any other. */
  function restore(version: VersionEntry) {
    setLooking(null);
    const content = parse(version.content);
    history.change(b.steps.restore, () => content);
    setMessage({ text: b.versions.restored(version.number), tone: "ok" });
  }

  return {
    form,
    history,
    values: form.values,
    published: publishedNow,
    message,
    setMessage,
    looking,
    setLooking,
    lookingContent: looking ? parse(looking.content) : null,
    busy,
    publish,
    restore
  };
}
