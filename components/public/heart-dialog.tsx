"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t } from "@/lib/labels";
import { MAX_NAME_LENGTH } from "@/lib/hearts/limits";
import { HeartIcon } from "./heart-button";
import { heartStore } from "./heart-store";
import { prefersReducedMotion } from "./use-reduced-motion";

/** Closes a dialog after its closing animation (instantly with Reduce Motion). */
export function closeDialog(dialog: HTMLDialogElement | null, then?: () => void) {
  if (!dialog?.open) return;
  if (prefersReducedMotion()) {
    dialog.close();
    then?.();
    return;
  }
  dialog.classList.add("closing");
  setTimeout(() => {
    dialog.classList.remove("closing");
    dialog.close();
    then?.();
  }, 180);
}

/** "Kuka olet?": the name the heart needs, asked once and remembered on this device. Also "Vaihda nimi". */
export function HeartDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const asking = useSyncExternalStore(heartStore.subscribe, heartStore.asking, () => false);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (asking && !d.open) {
      setError("");
      if (input.current) input.current.value = heartStore.name();
      d.showModal();
      input.current?.focus();
    } else if (!asking && d.open) {
      closeDialog(d);
    }
  }, [asking]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const name = input.current?.value.trim() ?? "";
    if (!name) {
      setError(t.hearts.nameRequiredLong);
      input.current?.focus();
      return;
    }
    heartStore.setName(name);
    heartStore.answer(name);
  };

  return (
    <dialog
      ref={dialog}
      className="name-dialog"
      aria-labelledby="name-title"
      onCancel={(event) => {
        event.preventDefault();
        heartStore.answer(null);
      }}
    >
      <form method="dialog" noValidate onSubmit={submit}>
        <div className="nd-heart">
          <HeartIcon />
        </div>
        <h2 id="name-title">{t.hearts.nameTitle}</h2>
        <p className="nd-text">{t.hearts.nameText}</p>
        <label htmlFor="nd-name">{t.hearts.nameLabel}</label>
        <input
          ref={input}
          id="nd-name"
          name="name"
          autoComplete="given-name"
          required
          maxLength={MAX_NAME_LENGTH}
          placeholder={t.hearts.namePlaceholder}
          aria-describedby="nd-help nd-error"
          aria-invalid={error ? true : undefined}
          onInput={() => error && setError("")}
        />
        <p id="nd-error" className="nd-error" aria-live="assertive">
          {error}
        </p>
        <p id="nd-help" className="nd-help">
          {t.hearts.nameHelp}
        </p>
        <div className="nd-actions">
          <button type="button" className="btn-quiet" onClick={() => heartStore.answer(null)}>
            {t.hearts.cancel}
          </button>
          <button type="submit" className="btn-solid">
            {t.hearts.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** The site's one message line, for what the heart did. */
export function Toast() {
  const message = useSyncExternalStore(heartStore.subscribe, heartStore.message, heartStore.message);
  // The id of the message whose time is up; a newer message shows until its own time is up.
  const [expired, setExpired] = useState(0);
  useEffect(() => {
    if (!message.text) return;
    const timer = setTimeout(() => setExpired(message.id), 3200);
    return () => clearTimeout(timer);
  }, [message]);
  const shown = !!message.text && expired !== message.id;
  return (
    <div className={`toast${shown ? " show" : ""}`} role="status">
      {message.text}
    </div>
  );
}

/** "Vaihda nimesi" in the footer, for a visitor who has given a name. */
export function ChangeName() {
  const name = useSyncExternalStore(heartStore.subscribe, heartStore.name, () => "");
  if (!name) return null;
  return (
    <button
      type="button"
      className="linkish"
      onClick={async () => {
        const name = await heartStore.askName();
        if (name) heartStore.toast(t.hearts.nameSaved(name));
      }}
    >
      {t.site.changeName}
    </button>
  );
}
