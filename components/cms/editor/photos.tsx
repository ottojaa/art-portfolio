"use client";

// The work's pictures: the main one large with the way into cropping, uploads as they go, and the other photos
// (details, on a wall) in order, one of them main.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { makeMainPhotoAction, orderPhotosAction, removePhotoAction } from "@/app/hallinta/_actions/artworks";
import type { CmsPhoto } from "@/lib/artworks/cms-view";
import { t } from "@/lib/labels";
import { ArtworkPicture, fitPlain } from "../artwork-picture";
import { ConfirmDialog } from "../confirm-dialog";
import { Icon } from "../icons";
import { Picker } from "../upload/picker";
import { uploadText, useUploads, type Upload } from "../upload/upload-queue";
import styles from "./editor.module.css";

function UploadCard({ upload, onRetry, onRemove }: { upload: Upload; onRetry: () => void; onRemove: () => void }) {
  const failed = upload.state === "failed";
  return (
    <div className={styles.uploadCard}>
      <span className={styles.uploadPreview}>
        {/* A local preview of the picked file, before the server has it. HEIC may not show in every browser. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={upload.previewUrl} alt="" className={fitPlain} onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
      </span>
      <div className={styles.uploadText} role={failed ? "alert" : "status"}>
        <p>
          {failed ? <Icon name={upload.problem === "offline" ? "wifiOff" : "alert"} size={20} /> : null} {uploadText(upload)}
        </p>
        {upload.state === "sending" || upload.state === "processing" ? (
          <progress max={1} value={upload.state === "processing" ? undefined : upload.progress} aria-label={uploadText(upload)} />
        ) : null}
        {failed ? (
          <div className={styles.buttonRow}>
            {upload.problem === "signedOut" ? (
              <a className="button primary" href="/hallinta/kirjaudu" target="_blank" rel="noreferrer">
                {t.studio.upload.signInAgain}
              </a>
            ) : null}
            {upload.problem !== "refused" ? (
              <button type="button" className="primary" onClick={onRetry}>
                <Icon name="restore" size={18} />
                {t.studio.upload.retry}
              </button>
            ) : null}
            <button type="button" className="quiet" onClick={onRemove}>
              {t.studio.upload.remove}
            </button>
          </div>
        ) : null}
        {failed && upload.problem === "offline" ? <p className="hint">{t.studio.upload.retrying}</p> : null}
      </div>
    </div>
  );
}

export function Photos({ artworkId, photos, framed }: { artworkId: string; photos: CmsPhoto[]; framed: boolean }) {
  const e = t.studio.editor;
  const router = useRouter();
  const { uploads, add, retry, remove } = useUploads(artworkId);
  const [removing, setRemoving] = useState<CmsPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const main = photos.find((p) => p.isMain) ?? photos[0];

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    await work();
    setBusy(false);
    router.refresh();
  }

  const move = (photo: CmsPhoto, by: -1 | 1) => {
    const ids = photos.map((p) => p.id);
    const from = ids.indexOf(photo.id);
    ids.splice(from, 1);
    ids.splice(from + by, 0, photo.id);
    void run(() => orderPhotosAction(artworkId, ids));
  };

  return (
    <div className={styles.photos}>
      {main?.picture ? (
        <figure className={styles.mainPhoto}>
          <span className={styles.mainMat}>
            <ArtworkPicture picture={main.picture} sizes="(min-width: 900px) 40vw, 92vw" className={styles.mainPicture} alt={t.studio.editor.main} eager />
          </span>
          <figcaption className={styles.buttonRow}>
            <Link href={`/hallinta/teokset/${artworkId}/rajaa/${main.id}`} className="button primary">
              <Icon name="crop" />
              {main.corners ? e.recrop : e.crop}
            </Link>
            {main.waiting ? <span className={styles.waiting}><Icon name="clock" size={16} /> {e.waitingPhoto}</span> : null}
          </figcaption>
          {framed ? <p className="hint">{e.cropToPaper}</p> : null}
        </figure>
      ) : null}

      {uploads.map((upload) => (
        <UploadCard key={upload.key} upload={upload} onRetry={() => retry(upload.key)} onRemove={() => remove(upload.key)} />
      ))}

      {!main && uploads.length === 0 ? <Picker onFiles={(files) => add(artworkId, files)} /> : null}

      {photos.length > 1 ? (
        <>
          <h3 className={styles.subhead}>{e.morePhotos}</h3>
          <ol className={styles.photoList}>
            {photos.map((photo, index) => (
              <li key={photo.id} className={styles.photoItem}>
                <span className={styles.thumbMat}>
                  {photo.picture ? <ArtworkPicture picture={photo.picture} sizes="120px" className={styles.thumb} fit /> : null}
                </span>
                <div className={styles.photoInfo}>
                  {photo.isMain ? (
                    <span className={styles.mainBadge}>
                      <Icon name="star" size={16} /> {e.main}
                    </span>
                  ) : (
                    <button type="button" className={styles.small} disabled={busy} onClick={() => void run(() => makeMainPhotoAction(artworkId, photo.id))}>
                      <Icon name="star" size={16} />
                      {e.makeMain}
                    </button>
                  )}
                  {photo.waiting ? <span className={styles.waiting}><Icon name="clock" size={16} /> {e.waitingPhoto}</span> : null}
                  <div className={styles.photoButtons}>
                    <button type="button" className="quiet" aria-label={`${e.photoEarlier} (${index + 1})`} disabled={busy || index === 0} onClick={() => move(photo, -1)}>
                      <Icon name="up" />
                    </button>
                    <button type="button" className="quiet" aria-label={`${e.photoLater} (${index + 1})`} disabled={busy || index === photos.length - 1} onClick={() => move(photo, 1)}>
                      <Icon name="down" />
                    </button>
                    <Link href={`/hallinta/teokset/${artworkId}/rajaa/${photo.id}`} className="button quiet" aria-label={`${e.crop} (${index + 1})`}>
                      <Icon name="crop" />
                    </Link>
                    <button type="button" className="quiet danger" aria-label={`${e.removePhoto} (${index + 1})`} disabled={busy} onClick={() => setRemoving(photo)}>
                      <Icon name="bin" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : null}

      {main ? (
        <details className={styles.addPhotos}>
          <summary className="button">
            <Icon name="plus" />
            {t.studio.upload.addMore}
          </summary>
          <p className="hint">{t.studio.upload.addMoreHint}</p>
          <Picker compact onFiles={(files) => add(artworkId, files)} />
        </details>
      ) : null}

      <ConfirmDialog
        open={removing !== null}
        title={t.studio.remove.photoTitle}
        confirm={t.studio.remove.confirm}
        cancel={t.studio.remove.cancel}
        tone="danger"
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const photo = removing!;
          setRemoving(null);
          void run(() => removePhotoAction(artworkId, photo.id));
        }}
      >
        <p>{t.studio.remove.photoBody}</p>
      </ConfirmDialog>
    </div>
  );
}
