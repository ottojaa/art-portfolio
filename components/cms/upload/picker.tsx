"use client";

import { useRef, useState, type DragEvent } from "react";
import { t } from "@/lib/labels";
import { MAX_UPLOAD_BYTES } from "@/lib/photos/errors";
import { Icon } from "../icons";
import styles from "./picker.module.css";

const ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
const isPicture = (file: File) => /^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

/**
 * Where a work starts: take a photo on the spot, pick from the phone's pictures, or drop files on a computer.
 * Files that can't be pictures are refused here, with the reason next to the buttons.
 */
export function Picker({ onFiles, multiple = true, compact = false, label }: { onFiles: (files: File[]) => void; multiple?: boolean; compact?: boolean; label?: string }) {
  const u = t.studio.upload;
  const camera = useRef<HTMLInputElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  function take(list: FileList | null) {
    const picked = [...(list ?? [])];
    const wrong = picked.filter((f) => !isPicture(f)).map((f) => u.notPicture(f.name));
    const big = picked.filter((f) => isPicture(f) && f.size > MAX_UPLOAD_BYTES).map((f) => u.tooBig(f.name));
    setProblems([...wrong, ...big]);
    const good = picked.filter((f) => isPicture(f) && f.size <= MAX_UPLOAD_BYTES);
    if (good.length) onFiles(multiple ? good : good.slice(0, 1));
    if (camera.current) camera.current.value = "";
    if (files.current) files.current.value = "";
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  };

  return (
    <div
      className={`${styles.zone} ${compact ? styles.compact : ""} ${over ? styles.over : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      {label ? <p className={styles.label}>{label}</p> : null}
      <div className={styles.buttons}>
        <button type="button" className={`primary ${styles.camera}`} onClick={() => camera.current?.click()}>
          <Icon name="camera" />
          {u.takePhoto}
        </button>
        <button type="button" onClick={() => files.current?.click()}>
          <Icon name="image" />
          <span className={styles.onPhone}>{u.choose}</span>
          <span className={styles.onComputer}>{u.chooseFiles}</span>
        </button>
      </div>
      <p className={styles.drop} aria-hidden="true">
        <Icon name="upload" size={20} /> {over ? u.dropHere : `${u.dropOr} ${u.drop.toLowerCase()}`}
      </p>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.target.files)} aria-label={u.takePhoto} />
      <input ref={files} type="file" accept={ACCEPT} multiple={multiple} hidden onChange={(e) => take(e.target.files)} aria-label={u.chooseFiles} />
      {problems.map((problem) => (
        <p key={problem} role="alert" className={styles.problem}>
          {problem}
        </p>
      ))}
    </div>
  );
}
