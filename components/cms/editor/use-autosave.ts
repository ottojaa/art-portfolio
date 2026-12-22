"use client";

// Drafts save by themselves about a second after she stops typing. Until the server has a change it is also kept
// on this device (localStorage), so a lost connection or a closed tab loses nothing. Another window's save is
// heard at once; if both have changes, she chooses which to keep, and nothing is overwritten without her say.
// The artwork editor, the page editor and the look all save through this.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "saved" | "dirty" | "saving" | "offline" | "invalid" | "conflict";
export type FieldErrors = Record<string, string | undefined>;

/** What a save action answers. */
export type SaveResult = { ok: true; revision?: number } | { ok: false; problem: string; fields?: string[] };

export interface AutosaveOptions<V> {
  /** Names this draft on the device and between windows, as `teos:<id>`. */
  key: string;
  serverRevision: number;
  serverValues: V;
  /** Saves `values` over `revision`; with `force`, over whatever is saved now (she chose to keep this window's). */
  save: (revision: number, values: V, force: boolean) => Promise<SaveResult>;
  /** Problems she can fix before it can be saved, by field. */
  check?: (values: V) => FieldErrors;
  onSaved?: () => void;
}

interface Stored<V> {
  base: number;
  values: V;
}

const DELAY = 900;
const noProblems = () => ({});
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function readStored<V>(key: string): Stored<V> | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as Stored<V> | null;
  } catch {
    return null;
  }
}
function writeStored<V>(key: string, stored: Stored<V> | null) {
  try {
    if (stored) localStorage.setItem(key, JSON.stringify(stored));
    else localStorage.removeItem(key);
  } catch {
    // Storage full or refused: the server copy is still the safe one.
  }
}

export function useAutosave<V>({ key: id, serverRevision, serverValues, save, check = noProblems, onSaved }: AutosaveOptions<V>) {
  const router = useRouter();
  const [values, setValuesState] = useState(serverValues);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [restored, setRestored] = useState(false);
  const [otherTab, setOtherTab] = useState(false);
  const revision = useRef(serverRevision);
  const latest = useRef(serverValues);
  const saved = useRef(serverValues);
  const inFlight = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const statusRef = useRef<SaveStatus>("saved");
  const channel = useRef<BroadcastChannel | null>(null);
  const tab = useRef("");
  const onSavedRef = useRef(onSaved);
  const saveRef = useRef(save);
  const checkRef = useRef(check);
  useEffect(() => {
    onSavedRef.current = onSaved;
    saveRef.current = save;
    checkRef.current = check;
  });
  // The timer calls the newest saveNow through this, as saveNow can't name itself while it is being made.
  const saveLater = useRef<() => void>(() => {});

  const setState = useCallback((next: SaveStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const saveNow = useCallback(
    async (force = false): Promise<void> => {
      clearTimeout(timer.current);
      if (inFlight.current) {
        await inFlight.current;
        if (same(latest.current, saved.current) && !force) return;
      }
      const sending = latest.current;
      const problems = checkRef.current(sending);
      setErrors(problems);
      if (Object.keys(problems).length) return setState("invalid");
      if (same(sending, saved.current) && !force) return setState("saved");
      if (statusRef.current === "conflict" && !force) return;
      setState("saving");
      const run = (async () => {
        try {
          const result = await saveRef.current(revision.current, sending, force);
          if (result.ok) {
            revision.current = result.revision ?? revision.current;
            saved.current = sending;
            setSavedAt(new Date());
            onSavedRef.current?.();
            channel.current?.postMessage({ tab: tab.current, revision: revision.current });
            if (same(latest.current, sending)) {
              writeStored(id, null);
              setState("saved");
            } else {
              writeStored(id, { base: revision.current, values: latest.current });
              setState("dirty");
              timer.current = setTimeout(() => saveLater.current(), DELAY);
            }
          } else if (result.problem === "conflict") {
            setState("conflict");
          } else if (result.problem === "invalid") {
            const fields = Object.fromEntries((result.fields ?? []).map((f) => [f, " "])) as FieldErrors;
            setErrors({ ...checkRef.current(sending), ...fields });
            setState("invalid");
          }
        } catch {
          // No answer: the connection is gone. The change waits on this device and goes when it comes back.
          setState("offline");
        }
      })();
      inFlight.current = run;
      await run;
      inFlight.current = null;
    },
    [id, setState]
  );
  useEffect(() => {
    saveLater.current = () => void saveNow();
  }, [saveNow]);

  const setValues = useCallback(
    (change: (values: V) => V) => {
      setValuesState((current) => {
        const next = change(current);
        latest.current = next;
        writeStored(id, { base: revision.current, values: next });
        return next;
      });
      if (statusRef.current !== "conflict" && statusRef.current !== "saving") setState("dirty");
      setRestored(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNow(), DELAY);
    },
    [id, saveNow, setState]
  );

  // On opening: changes this device kept but the server never got are brought back and saved.
  useEffect(() => {
    const stored = readStored<V>(id);
    if (!stored || same(stored.values, serverValues)) {
      writeStored(id, null);
      return;
    }
    latest.current = stored.values;
    // What this device kept can only be read once the page runs in the browser, so it comes in after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValuesState(stored.values);
    if (stored.base === serverRevision) {
      setRestored(true);
      void saveNow();
    } else {
      setState("conflict");
    }
    // Only when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A newer version from the server (another window, or after Julkaise) is taken when nothing here is unsaved.
  const server = useRef({ revision: serverRevision, values: serverValues });
  useEffect(() => {
    server.current = { revision: serverRevision, values: serverValues };
  });
  const adopt = useCallback(() => {
    revision.current = server.current.revision;
    saved.current = server.current.values;
    latest.current = server.current.values;
    setValuesState(server.current.values);
    setErrors({});
    writeStored(id, null);
  }, [id]);
  useEffect(() => {
    const clean = same(latest.current, saved.current) && (statusRef.current === "saved" || statusRef.current === "offline");
    if (serverRevision > revision.current && clean) adopt();
  }, [serverRevision, serverValues, adopt]);

  // Another window of this work saved: refresh if we have nothing unsaved, else say so now rather than at our save.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    tab.current = crypto.randomUUID();
    const bc = new BroadcastChannel(id);
    channel.current = bc;
    bc.onmessage = (event: MessageEvent<{ tab: string; revision: number }>) => {
      if (event.data.tab === tab.current || event.data.revision <= revision.current) return;
      if (same(latest.current, saved.current) && statusRef.current !== "saving") {
        setOtherTab(true);
        router.refresh();
      } else {
        setState("conflict");
      }
    };
    return () => {
      bc.close();
      channel.current = null;
    };
  }, [id, router, setState]);

  // Back online: send what waited.
  useEffect(() => {
    const again = () => {
      if (statusRef.current === "offline" || statusRef.current === "dirty") void saveNow();
    };
    window.addEventListener("online", again);
    const interval = setInterval(() => statusRef.current === "offline" && void saveNow(), 15000);
    return () => {
      window.removeEventListener("online", again);
      clearInterval(interval);
    };
  }, [saveNow]);

  // Leaving the page sends what is still waiting (it is on this device in any case).
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === "hidden" && statusRef.current === "dirty") void saveNow();
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [saveNow]);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** After a conflict: keep this window's version, over whatever was saved elsewhere. */
  const keepMine = useCallback(async () => {
    setState("dirty");
    await saveNow(true);
  }, [saveNow, setState]);

  /** After a conflict: drop this window's changes and show what is saved (the newest, once the page has it). */
  const showSaved = useCallback(() => {
    adopt();
    setState("saved");
    router.refresh();
  }, [adopt, router, setState]);

  return {
    values,
    setValues,
    status,
    errors,
    savedAt,
    restored,
    otherTab,
    revision: () => revision.current,
    /** Saves now and waits: before Julkaise. Resolves false if it couldn't be saved. */
    flush: async () => {
      await saveNow();
      return statusRef.current === "saved";
    },
    setRevision: (next: number) => {
      revision.current = next;
    },
    setFieldErrors: setErrors,
    keepMine,
    showSaved
  };
}
