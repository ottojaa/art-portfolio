"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  binArtworkNowAction,
  discardPendingAction,
  publishArtworkAction,
  saveArtworkEditsAction,
  unpublishArtworkAction
} from "@/app/hallinta/_actions/artworks";
import type { NavPage } from "@/components/public/site-header";
import type { ArtworkSuggestions, CmsArtwork } from "@/lib/artworks/cms-view";
import type { SiteSettings } from "@/lib/documents/content";
import { formatSize } from "@/lib/format";
import { t, te } from "@/lib/labels";
import { ConfirmDialog } from "../confirm-dialog";
import { Icon } from "../icons";
import { StatusBadge } from "../status-badge";
import { ArtworkLook } from "../builder/artwork-look";
import { Colours } from "./colours";
import { Check, Choice, Section, TextField, Toggles } from "./fields";
import { FRAME_KINDS, KNOWN_MEDIA, checkValues, frameWidthFor, inputFromValues, valuesFromInput, type FormValues } from "./form-values";
import { Photos } from "./photos";
import { useAutosave, type SaveStatus } from "./use-autosave";
import styles from "./editor.module.css";

const e = t.studio.editor;
const p = t.studio.publish;
const time = (date: Date) => new Intl.DateTimeFormat("fi-FI", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Helsinki" }).format(date);

function saveText(status: SaveStatus, savedAt: Date | null, waiting: boolean) {
  const s = t.studio.saving;
  if (status === "saving") return s.saving;
  if (status === "dirty") return s.unsaved;
  if (status === "offline") return s.offline;
  if (status === "invalid") return s.invalid;
  if (status === "conflict") return s.conflict;
  if (!savedAt) return "";
  return waiting ? s.savedPending(time(savedAt)) : s.saved(time(savedAt));
}

/** One work, as she thinks about it: the picture, its label, how it's made, frame, colours, her words, who has it. */
export function ArtworkEditor({ artwork, suggestions, site, menu }: { artwork: CmsArtwork; suggestions: ArtworkSuggestions; site: SiteSettings; menu: NavPage[] }) {
  const router = useRouter();
  const serverValues = useMemo(() => valuesFromInput(artwork.input), [artwork.input]);
  // Whether edits wait for Julkaise, as last heard: from a save or Julkaise just now, else from the server.
  const [knownPending, setKnownPending] = useState<{ revision: number; pending: boolean } | null>(null);
  const form = useAutosave({
    key: `teos:${artwork.id}`,
    serverRevision: artwork.revision,
    serverValues,
    save: (revision, values, force) => saveArtworkEditsAction(artwork.id, revision, inputFromValues(values), force),
    check: checkValues,
    onSaved: () => setKnownPending({ revision: artwork.revision, pending: artwork.status === "published" })
  });
  const { values, errors } = form;
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "problem" } | null>(null);
  const [working, setWorking] = useState(false);
  const [confirm, setConfirm] = useState<"bin" | "discard" | null>(null);
  const widthInput = useRef<HTMLDivElement>(null);
  // An edit makes the last word about publishing out of date, so it goes.
  const change = (update: (values: FormValues) => FormValues) => {
    setMessage(null);
    form.setValues(update);
  };
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => change((v) => ({ ...v, [key]: value }));

  const published = artwork.status === "published";
  const waiting = published && (knownPending && knownPending.revision >= artwork.revision ? knownPending.pending : artwork.hasPending);
  const framed = values.frame !== "";
  const lookForm = useMemo(() => inputFromValues(values), [values]);

  async function publish() {
    setWorking(true);
    setMessage(null);
    if (!(await form.flush())) {
      setWorking(false);
      return;
    }
    const result = await publishArtworkAction(artwork.id, form.revision());
    setWorking(false);
    if (result.ok) {
      if (result.revision) form.setRevision(result.revision);
      setKnownPending({ revision: result.revision ?? artwork.revision, pending: false });
      setMessage({ text: published ? p.changesPublished : p.published, tone: "ok" });
      router.refresh();
    } else if (result.problem === "needsSize") {
      form.setFieldErrors({ widthCm: p.needsSize, heightCm: " " });
      setMessage({ text: p.needsSize, tone: "problem" });
      widthInput.current?.querySelector("input")?.focus();
    } else if (result.problem === "conflict") {
      setMessage({ text: t.studio.saving.conflict, tone: "problem" });
    }
  }

  async function unpublish(status: "hidden" | "draft") {
    setWorking(true);
    await form.flush();
    await unpublishArtworkAction(artwork.id, status);
    setWorking(false);
    setMessage({ text: status === "hidden" ? p.hidden : t.cms.saved, tone: "ok" });
    router.refresh();
  }

  async function discard() {
    setConfirm(null);
    setWorking(true);
    const result = await discardPendingAction(artwork.id, form.revision());
    setWorking(false);
    if (result.ok) {
      setMessage({ text: p.discarded, tone: "ok" });
      form.showSaved();
    } else setMessage({ text: t.studio.saving.conflict, tone: "problem" });
  }

  async function toBin() {
    setConfirm(null);
    setWorking(true);
    await binArtworkNowAction(artwork.id, true);
    router.push(`/hallinta/teokset?viesti=roskakoriin`);
  }

  // What saving says, as sentences: when it was saved, and whether something came back or came from another window.
  const saveLine = [
    saveText(form.status, form.savedAt, waiting),
    form.restored ? t.studio.saving.restored : "",
    form.otherTab && form.status === "saved" ? t.studio.saving.otherTab : ""
  ]
    .filter(Boolean)
    .map((part, index, parts) => (index < parts.length - 1 && !/[.…!?]$/.test(part) ? `${part}.` : part))
    .join(" ");
  const note = published ? (waiting ? p.pendingNote : p.liveNote) : artwork.status === "hidden" ? p.hiddenNote : p.draftNote;
  const madeSummary = [
    values.support === "muu" ? values.supportOther || t.artwork.supports.muu : t.artwork.supports[values.support],
    ...values.media.map((m) => (t.artwork.knownMedia as Record<string, string>)[m] ?? m),
    values.otherMedia
  ]
    .filter(Boolean)
    .join(", ");
  const frameSummary = [
    framed ? `${e.summaryFramed}: ${(t.artwork.frameKinds as Record<string, string>)[values.frame] ?? values.frame}` : e.summaryNotFramed,
    framed && values.glazing !== "ei" ? t.artwork.glazings[values.glazing] : "",
    framed && Number(values.matWidthCm.replace(",", ".")) > 0 ? t.artwork.mat : "",
    values.hangsBothWays ? e.summaryBothWays : ""
  ]
    .filter(Boolean)
    .join(", ");
  const size = Number(values.widthCm.replace(",", ".")) && Number(values.heightCm.replace(",", "."))
    ? formatSize(Number(values.widthCm.replace(",", ".")), Number(values.heightCm.replace(",", ".")))
    : "";

  return (
    <div className={styles.editor}>
      <Link href="/hallinta/teokset" className={styles.back}>
        <Icon name="left" size={20} />
        {e.back}
      </Link>

      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{values.title || t.cms.untitled}</h1>
          <p className={styles.subtitle}>{[values.year, size].filter(Boolean).join(" · ")}</p>
          <StatusBadge status={artwork.status} pending={waiting} given={values.given} />
        </div>
      </header>

      <section className={`${styles.publishBar} ${waiting ? styles.publishWaiting : ""}`} aria-label={t.artwork.status}>
        <p className={styles.note}>{note}</p>
        <div className={styles.buttonRow}>
          {!published || waiting ? (
            <button type="button" className="primary" onClick={publish} disabled={working || form.status === "conflict"}>
              <Icon name="eye" />
              {working ? p.publishing : published ? p.publishChanges : p.publish}
            </button>
          ) : null}
          {published && !waiting ? (
            <a href={`/teokset/${artwork.slug}`} className="button" target="_blank" rel="noreferrer">
              <Icon name="external" />
              {e.viewOnSite}
            </a>
          ) : null}
          <details className={styles.more}>
            <summary className="button quiet">
              <Icon name="more" />
              {e.actions}
            </summary>
            <div className={styles.moreMenu}>
              {published && waiting ? (
                <button type="button" className="quiet" onClick={() => setConfirm("discard")} disabled={working}>
                  <Icon name="restore" />
                  {p.discard}
                </button>
              ) : null}
              {published && waiting ? (
                <a href={`/teokset/${artwork.slug}`} className="button quiet" target="_blank" rel="noreferrer">
                  <Icon name="external" />
                  {e.viewOnSite}
                </a>
              ) : null}
              {published ? (
                <button type="button" className="quiet" onClick={() => unpublish("hidden")} disabled={working}>
                  <Icon name="eyeOff" />
                  {p.hide}
                </button>
              ) : null}
              {artwork.status !== "draft" ? (
                <button type="button" className="quiet" onClick={() => unpublish("draft")} disabled={working}>
                  <Icon name="pencil" />
                  {p.toDraft}
                </button>
              ) : null}
              <button type="button" className="quiet danger" onClick={() => setConfirm("bin")} disabled={working}>
                <Icon name="bin" />
                {e.bin}
              </button>
            </div>
          </details>
        </div>
        <p className={styles.saveState} role="status" aria-live="polite" data-state={form.status}>
          {form.status === "offline" ? <Icon name="wifiOff" size={18} /> : form.status === "saved" && form.savedAt ? <Icon name="check" size={18} /> : null}
          {saveLine ? <span>{saveLine}</span> : null}
        </p>
        {message ? (
          <p role={message.tone === "ok" ? "status" : "alert"} className={`${styles.message} ${message.tone === "ok" ? "ok" : "alert"}`}>
            {message.text}
          </p>
        ) : null}
      </section>

      {form.status === "conflict" ? (
        <section className={styles.conflict} role="alert">
          <p>
            <strong>{t.studio.saving.conflict}</strong> {t.studio.saving.conflictHint}
          </p>
          <div className={styles.buttonRow}>
            <button type="button" className="primary" onClick={() => void form.keepMine()}>
              {t.studio.saving.keepMine}
            </button>
            <button type="button" onClick={form.showSaved}>
              {t.studio.saving.showSaved}
            </button>
          </div>
        </section>
      ) : null}

      <div className={styles.columns}>
        <section className={styles.pictureColumn} aria-labelledby="kuva">
          <h2 id="kuva" className="visually-hidden">
            {e.picture}
          </h2>
          <Photos artworkId={artwork.id} photos={artwork.photos} framed={framed} />
        </section>

        <form className={styles.fields} onSubmit={(event) => event.preventDefault()} aria-label={values.title}>
          <section className={styles.label} aria-labelledby="nimikyltti">
            <h2 id="nimikyltti" className={styles.groupTitle}>
              {e.label}
            </h2>
            <p className="hint">{e.labelHint}</p>
            <TextField label={e.title} name="title" value={values.title} error={errors.title} onChange={(v) => set("title", v)} />
            <div className={styles.sizeRow} ref={widthInput}>
              <TextField label={e.width} name="widthCm" value={values.widthCm} error={errors.widthCm} inputMode="decimal" suffix={e.cm} onChange={(v) => set("widthCm", v)} />
              <span className={styles.times} aria-hidden="true">
                ×
              </span>
              <TextField label={e.height} name="heightCm" value={values.heightCm} error={errors.heightCm} inputMode="decimal" suffix={e.cm} onChange={(v) => set("heightCm", v)} />
            </div>
            <p className="hint">{e.sizeHint}</p>
            <TextField label={e.year} name="year" value={values.year} error={errors.year} inputMode="numeric" className={styles.short} onChange={(v) => set("year", v)} />
          </section>

          <Section title={e.made} summary={madeSummary || e.notSet}>
            <Choice
              label={e.support}
              value={values.support}
              options={Object.entries(t.artwork.supports) as [FormValues["support"], string][]}
              onChange={(v) => set("support", v)}
            />
            {values.support === "muu" ? (
              <TextField label={e.supportOther} value={values.supportOther} list="pohjat" onChange={(v) => set("supportOther", v)} />
            ) : null}
            <Toggles label={e.media} values={values.media} options={KNOWN_MEDIA.map((m) => [m, (t.artwork.knownMedia as Record<string, string>)[m]!])} onChange={(v) => set("media", v)} />
            <TextField label={e.otherMedia} hint={e.otherMediaHint} value={values.otherMedia} list="tekniikat" onChange={(v) => set("otherMedia", v)} />
          </Section>

          <Section title={e.frame} summary={frameSummary}>
            <Choice
              label={e.frameKind}
              value={values.frame === "" ? "" : FRAME_KINDS.includes(values.frame) ? values.frame : "muu"}
              options={[
                ["", t.artwork.frameNone],
                ...(Object.entries(t.artwork.frameKinds) as [string, string][]),
                // Only for a frame described in her own words before: the kinds above are what the site draws.
                ...(framed && !FRAME_KINDS.includes(values.frame) ? ([["muu", t.artwork.frameOther]] as [string, string][]) : [])
              ]}
              onChange={(v) => {
                if (v === "muu") return;
                change((current) => ({ ...current, frame: v, frameWidthCm: v ? frameWidthFor(v, current) : current.frameWidthCm }));
              }}
            />
            {framed && !FRAME_KINDS.includes(values.frame) ? (
              <TextField label={t.artwork.frameOther} hint={e.frameKindHint} value={values.frame} list="kehykset" onChange={(v) => set("frame", v)} />
            ) : null}
            {framed ? (
              <>
                <TextField label={e.frameWidth} value={values.frameWidthCm} error={errors.frameWidthCm} inputMode="decimal" suffix={e.cm} className={styles.short} onChange={(v) => set("frameWidthCm", v)} />
                <Choice label={e.glazing} value={values.glazing} options={Object.entries(t.artwork.glazings) as [FormValues["glazing"], string][]} onChange={(v) => set("glazing", v)} />
                <TextField label={e.matWidth} hint={e.matHint} value={values.matWidthCm} error={errors.matWidthCm} inputMode="decimal" suffix={e.cm} className={styles.short} onChange={(v) => set("matWidthCm", v)} />
                <p className="hint">{e.cropToPaper}</p>
              </>
            ) : null}
            <Check label={e.hangsBothWays} checked={values.hangsBothWays} onChange={(v) => set("hangsBothWays", v)} />
          </Section>

          <Section
            title={e.colours}
            summary={artwork.colours.length || values.coloursAdded.length ? undefined : e.notSet}
          >
            <p className="hint">{e.coloursHint}</p>
            <Colours
              found={artwork.coloursFound}
              shares={artwork.colourShares}
              added={values.coloursAdded}
              removed={values.coloursRemoved}
              palette={(artwork.photos.find((ph) => ph.isMain) ?? artwork.photos[0])?.palette ?? []}
              onChange={(added, removed) => change((v) => ({ ...v, coloursAdded: added, coloursRemoved: removed }))}
            />
            <TextField label={e.colourNote} hint={e.colourNoteHint} value={values.colourNote} multiline rows={2} onChange={(v) => set("colourNote", v)} />
          </Section>

          <Section title={e.words} summary={values.description ? `${values.description.slice(0, 60)}${values.description.length > 60 ? "…" : ""}` : e.notSet}>
            <TextField label={e.description} hint={e.wordsHint} value={values.description} multiline rows={7} onChange={(v) => set("description", v)} />
          </Section>

          <Section title={e.given} summary={values.given ? values.givenTo || t.artwork.given : e.none}>
            <Check label={e.isGiven} checked={values.given} onChange={(v) => set("given", v)} />
            {values.given ? <TextField label={e.givenTo} hint={e.givenToHint} value={values.givenTo} list="ihmiset" onChange={(v) => set("givenTo", v)} /> : null}
          </Section>

          <Section title={e.room} summary={values.room ? te.artworkLook.ownRoom : e.siteRoom} id="huone">
            <ArtworkLook
              artwork={artwork}
              values={{ wallColour: values.wallColour, valoTint: values.valoTint, bandColour: values.bandColour, room: values.room }}
              form={lookForm}
              site={site}
              menu={menu}
              onChange={(update) => change((v) => ({ ...v, ...update }))}
            />
          </Section>

          <datalist id="tekniikat">
            {suggestions.media.filter((m) => !KNOWN_MEDIA.includes(m)).map((m) => <option key={m} value={m} />)}
          </datalist>
          <datalist id="kehykset">
            {suggestions.frames.filter((f) => !FRAME_KINDS.includes(f)).map((f) => <option key={f} value={f} />)}
          </datalist>
          <datalist id="pohjat">
            {[...new Set([...e.supportSuggestions, ...suggestions.supports])].map((f) => <option key={f} value={f} />)}
          </datalist>
          <datalist id="ihmiset">
            {suggestions.people.map((f) => <option key={f} value={f} />)}
          </datalist>
        </form>
      </div>

      <ConfirmDialog
        open={confirm === "bin"}
        title={t.studio.remove.title(`”${values.title}”`)}
        confirm={t.studio.remove.confirm}
        cancel={t.studio.remove.cancel}
        tone="danger"
        busy={working}
        onCancel={() => setConfirm(null)}
        onConfirm={toBin}
      >
        <p>{t.studio.remove.body}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === "discard"}
        title={p.discard}
        confirm={p.discardDo}
        cancel={t.studio.remove.cancel}
        busy={working}
        onCancel={() => setConfirm(null)}
        onConfirm={discard}
      >
        <p>{p.discardConfirm}</p>
      </ConfirmDialog>
    </div>
  );
}
