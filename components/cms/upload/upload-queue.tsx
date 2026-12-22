"use client";

// Sends picked photos to the server one at a time, with real progress, and keeps each one on the device until the
// server has it. It lives in the CMS layout, so an upload carries on while she moves between pages. A failure
// says why next to the picture; a lost connection is retried by itself when the device is online again.
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/labels";
import { forgetUpload, keepUpload, storedUploads, type StoredUpload } from "./stored-files";

export type UploadState = "waiting" | "sending" | "processing" | "failed";
export type UploadProblem = "offline" | "signedOut" | "refused";

export interface Upload {
  key: string;
  artworkId: string;
  name: string;
  state: UploadState;
  /** 0 to 1, of the bytes sent. */
  progress: number;
  problem?: UploadProblem;
  message?: string;
  previewUrl: string;
}

interface Queue {
  uploads: Upload[];
  add: (artworkId: string, files: File[]) => void;
  retry: (key: string) => void;
  remove: (key: string) => void;
}

const QueueContext = createContext<Queue | null>(null);

export function useUploads(artworkId?: string) {
  const queue = useContext(QueueContext);
  if (!queue) throw new Error("useUploads needs the UploadProvider of the CMS layout");
  const uploads = artworkId ? queue.uploads.filter((u) => u.artworkId === artworkId) : queue.uploads;
  return { ...queue, uploads };
}

interface Result {
  ok: boolean;
  problem?: UploadProblem;
  message?: string;
}

/** One upload over XHR, which unlike fetch reports how much of the body has gone. */
function send(stored: StoredUpload, onProgress: (sent: number) => void, onSent: () => void): Promise<Result> {
  return new Promise((resolve) => {
    const body = new FormData();
    body.append("avain", stored.key);
    body.append("kuva", new File([stored.file], stored.name, { type: stored.type }));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/hallinta/teokset/${stored.artworkId}/kuvat`);
    xhr.setRequestHeader("accept", "application/json");
    xhr.timeout = 15 * 60 * 1000;
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.upload.onload = onSent;
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve({ ok: true });
      if (xhr.status === 401) return resolve({ ok: false, problem: "signedOut" });
      let message: string | undefined;
      try {
        message = (JSON.parse(xhr.responseText) as { message?: string }).message;
      } catch {
        // Not our JSON: a proxy or the server failing. Worth trying again.
      }
      resolve(message && xhr.status === 400 ? { ok: false, problem: "refused", message } : { ok: false, problem: "offline" });
    };
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => resolve({ ok: false, problem: "offline" });
    xhr.send(body);
  });
}

/** Runs `work` only in the one tab that holds this upload's lock, so two open tabs never send it twice at once. */
async function exclusively(key: string, work: () => Promise<void>) {
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    await navigator.locks.request(`kuva:${key}`, { ifAvailable: true }, async (lock) => {
      if (lock) await work();
    });
    return;
  }
  await work();
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  // A ref mirrors the list, so the sending loop always sees the newest.
  const [uploads, setUploadsState] = useState<Upload[]>([]);
  const list = useRef<Upload[]>([]);
  const setUploads = useCallback((change: (uploads: Upload[]) => Upload[]) => {
    list.current = change(list.current);
    setUploadsState(list.current);
  }, []);
  const files = useRef(new Map<string, StoredUpload>());
  const busy = useRef(false);

  const patch = useCallback(
    (key: string, change: Partial<Upload>) => setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...change } : u))),
    [setUploads]
  );

  const drop = useCallback(
    (key: string) => {
      files.current.delete(key);
      const gone = list.current.find((u) => u.key === key);
      if (gone) URL.revokeObjectURL(gone.previewUrl);
      setUploads((all) => all.filter((u) => u.key !== key));
      void forgetUpload(key);
    },
    [setUploads]
  );

  const pump = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      for (;;) {
        const next = list.current.find((u) => u.state === "waiting");
        if (!next) break;
        const stored = files.current.get(next.key);
        if (!stored) {
          drop(next.key);
          continue;
        }
        patch(next.key, { state: "sending", progress: 0, problem: undefined, message: undefined });
        let result: Result = { ok: false, problem: "offline" };
        await exclusively(next.key, async () => {
          result = await send(
            stored,
            (progress) => patch(next.key, { progress }),
            () => patch(next.key, { state: "processing", progress: 1 })
          );
        });
        if (result.ok) {
          drop(next.key);
          router.refresh();
        } else {
          patch(next.key, { state: "failed", problem: result.problem, message: result.message });
        }
      }
    } finally {
      busy.current = false;
    }
  }, [drop, patch, router]);

  const enqueue = useCallback(
    (stored: StoredUpload) => {
      if (files.current.has(stored.key)) return;
      files.current.set(stored.key, stored);
      setUploads((all) => [
        ...all,
        {
          key: stored.key,
          artworkId: stored.artworkId,
          name: stored.name,
          state: "waiting",
          progress: 0,
          previewUrl: URL.createObjectURL(stored.file)
        }
      ]);
    },
    [setUploads]
  );

  const add = useCallback(
    (artworkId: string, picked: File[]) => {
      for (const file of picked) {
        const stored: StoredUpload = {
          key: crypto.randomUUID(),
          artworkId,
          name: file.name,
          type: file.type,
          file,
          createdAt: Date.now()
        };
        enqueue(stored);
        void keepUpload(stored);
      }
      void pump();
    },
    [enqueue, pump]
  );

  const retry = useCallback(
    (key: string) => {
      patch(key, { state: "waiting", problem: undefined, message: undefined });
      void pump();
    },
    [patch, pump]
  );

  // Photos left from an earlier visit (a reload, a closed tab, a dropped connection) carry on.
  useEffect(() => {
    void storedUploads().then((left) => {
      for (const stored of left.sort((a, b) => a.createdAt - b.createdAt)) enqueue(stored);
      if (left.length) void pump();
    });
  }, [enqueue, pump]);

  // Back online, or back in the tab: try the ones the connection dropped.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      setUploads((all) => all.map((u) => (u.state === "failed" && u.problem === "offline" ? { ...u, state: "waiting" } : u)));
      void pump();
    };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [pump, setUploads]);

  // Leaving while a photo is only on this device is fine (it waits here), but leaving mid-send is worth a word.
  useEffect(() => {
    const sending = uploads.some((u) => u.state === "sending");
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploads]);

  const queue = useMemo(() => ({ uploads, add, retry, remove: drop }), [uploads, add, retry, drop]);

  return <QueueContext.Provider value={queue}>{children}</QueueContext.Provider>;
}

/** What to say about one upload, in her words. */
export function uploadText(upload: Upload): string {
  const u = t.studio.upload;
  if (upload.state === "waiting") return u.waiting;
  if (upload.state === "sending") return u.sending(Math.round(upload.progress * 100));
  if (upload.state === "processing") return u.processing;
  if (upload.problem === "signedOut") return u.signedOut;
  if (upload.problem === "refused") return upload.message ?? t.photo.errors.tuntematon;
  return u.offline;
}
