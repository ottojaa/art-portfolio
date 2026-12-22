"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./confirm-dialog.module.css";

interface Props {
  open: boolean;
  title: string;
  children: ReactNode;
  confirm: string;
  cancel: string;
  /** "danger" for a step that removes something (still undoable from the bin). */
  tone?: "danger" | "normal";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks plainly before a step she might not mean. Escape and the cancel button both back out; focus starts on cancel. */
export function ConfirmDialog({ open, title, children, confirm, cancel, tone = "normal", busy = false, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      cancelButton.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="confirm-title" className={styles.title}>
        {title}
      </h2>
      <div className={styles.body}>{children}</div>
      <div className={styles.buttons}>
        <button ref={cancelButton} type="button" onClick={onCancel} disabled={busy}>
          {cancel}
        </button>
        <button type="button" className={tone === "danger" ? styles.danger : "primary"} onClick={onConfirm} disabled={busy}>
          {confirm}
        </button>
      </div>
    </dialog>
  );
}
