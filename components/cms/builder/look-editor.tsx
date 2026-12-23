"use client";

// The site's look: names, the colour version, the stripe and the filter, the room, the all-works page's colours and
// search engines, beside the site itself (the home page, all works, or one work). Like a page, it saves as a draft,
// can be undone, and goes public with Julkaise; each group goes back to its defaults on its own.
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import type { NavPage } from "@/components/public/site-header";
import { framePath } from "@/components/preview/protocol";
import { settingsChanges } from "@/lib/documents/changes";
import { COLOUR_VERSIONS, isNamed, siteSettings, type SiteSettings } from "@/lib/documents/content";
import { t, te } from "@/lib/labels";
import { Icon } from "../icons";
import { TextField } from "../editor/fields";
import { Group, Switch } from "./controls";
import { ConflictChoice, EditorHead, EditorLayout, PageFrame, PublishDialog, SaveLine, UndoRedo, VersionList, type VersionEntry } from "./editor-shell";
import { RoomControls } from "./room-controls";
import { useDocumentDraft } from "./use-document";
import { SurfaceWallsControl } from "./walls";
import styles from "./builder.module.css";

const b = te.builder;
const l = te.look;

export interface LookEditorProps {
  look: { id: string; revision: number; draft: SiteSettings; published: SiteSettings | null; liveVersionId: string | null; versions: VersionEntry[] };
  defaults: SiteSettings;
  menu: NavPage[];
  works: { slug: string; title: string }[];
}

type Showing = "home" | "works" | "work";

export function LookEditor({ look, defaults, menu, works }: LookEditorProps) {
  const router = useRouter();
  const doc = useDocumentDraft<SiteSettings>({ id: look.id, revision: look.revision, draft: look.draft, published: look.published, parse: (v) => siteSettings.parse(v ?? {}) });
  const { form, history } = doc;
  const values = doc.values;
  const [showing, setShowing] = useState<Showing>("home");
  const [workSlug, setWorkSlug] = useState(works[0]?.slug ?? "");
  const [publishing, setPublishing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const showName = useId();

  const shown = doc.lookingContent ?? values;
  const message = useMemo(() => ({ settings: shown, menu }), [shown, menu]);
  const publicPath = showing === "home" ? "/" : showing === "works" ? "/teokset" : workSlug ? `/teokset/${workSlug}` : "/teokset";
  const changes = settingsChanges(look.published ? doc.published : null, values, defaults);
  const nothingToPublish = Boolean(doc.published) && changes[0] === b.changes.none;

  const set = <K extends keyof SiteSettings>(key: K, label: string, group?: string) => (value: SiteSettings[K]) =>
    history.change(b.steps.edit(label), (v) => ({ ...v, [key]: value }), group);
  const reset = (label: string, keys: (keyof SiteSettings)[]) => () => {
    history.change(b.steps.reset(label), (v) => ({ ...v, ...Object.fromEntries(keys.map((k) => [k, defaults[k]])) }));
    setAnnouncement(b.resetDone(label));
  };

  async function publish() {
    if (await doc.publish()) setPublishing(false);
  }

  async function openPreview() {
    await form.flush();
    router.push(`/hallinta/esikatselu?polku=${encodeURIComponent(publicPath)}&takaisin=${encodeURIComponent("/hallinta/asetukset")}`);
  }

  const head = (
    <EditorHead
      back="/hallinta"
      backLabel={b.back}
      title={l.title}
      primary={
        <button type="button" className="primary" onClick={() => setPublishing(true)} disabled={nothingToPublish || form.status === "conflict" || doc.busy}>
          {doc.busy ? b.publish.busy : b.publish.button}
        </button>
      }
      actions={
        <>
          <UndoRedo history={history} announce={setAnnouncement} />
          <button type="button" className="quiet" onClick={openPreview} title={b.previewHint}>
            <Icon name="eye" size={20} />
            {b.preview}
            <span className="visually-hidden">{b.previewHint}</span>
          </button>
        </>
      }
      status={
        <>
          <SaveLine form={form} waiting={!nothingToPublish} />
          {nothingToPublish ? <p className="hint">{b.publish.nothing}</p> : null}
          {doc.message ? (
            <p role={doc.message.tone === "ok" ? "status" : "alert"} className={doc.message.tone === "ok" ? "ok" : "alert"}>
              {doc.message.text}
            </p>
          ) : null}
          <p className="visually-hidden" role="status" aria-live="polite">
            {announcement}
          </p>
        </>
      }
    />
  );

  return (
    <EditorLayout
      label={b.panel}
      head={head}
      frame={<PageFrame src={`${framePath(publicPath)}?muokkaa=1`} message={message} onSelect={() => undefined} />}
      overlays={<PublishDialog open={publishing} lines={changes} busy={doc.busy} onConfirm={publish} onCancel={() => setPublishing(false)} />}
    >
      {form.status === "conflict" ? <ConflictChoice onKeepMine={() => void form.keepMine()} onShowSaved={form.showSaved} /> : null}
      {doc.looking ? (
        <div className={styles.looking} role="status">
          <p>{b.versions.looking(doc.looking.number, new Intl.DateTimeFormat("fi-FI", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Helsinki" }).format(doc.looking.published_at))}</p>
          <div className={styles.row}>
            <button type="button" className="primary" onClick={() => doc.restore(doc.looking!)}>
              <Icon name="restore" size={18} />
              {b.versions.restore}
            </button>
            <button type="button" onClick={() => doc.setLooking(null)}>
              {b.versions.backToDraft}
            </button>
          </div>
        </div>
      ) : null}

      <fieldset className={`${styles.control} ${styles.showing}`}>
        <legend className={styles.label}>{l.showing}</legend>
        <div className={styles.pillRow}>
          {(
            [
              ["home", l.showHome],
              ["works", l.showWorks],
              ["work", l.showWork]
            ] as [Showing, string][]
          ).map(([value, text]) => (
            <label key={value} className={styles.pillOption}>
              <input type="radio" name={showName} checked={showing === value} onChange={() => setShowing(value)} />
              <span>{text}</span>
            </label>
          ))}
        </div>
        {showing === "work" && works.length ? (
          <label className={styles.control}>
            <span className={styles.label}>{l.pickWork}</span>
            <select value={workSlug} onChange={(event) => setWorkSlug(event.target.value)}>
              {works.map((work) => (
                <option key={work.slug} value={work.slug}>
                  {work.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </fieldset>

      <Group title={l.names} summary={values.siteName} open={!isNamed(look.published)} onReset={reset(l.names, ["siteName", "artist"])}>
        <TextField label={l.siteName} hint={l.siteNameHint} value={values.siteName} onChange={set("siteName", l.siteName, "siteName")} />
        <TextField label={l.artist} hint={l.artistHint} value={values.artist} onChange={set("artist", l.artist, "artist")} />
      </Group>

      <Group title={l.version} summary={t.settings.colourVersions[values.colourVersion]} open onReset={reset(l.version, ["colourVersion"])}>
        <div className={styles.versionCards} role="radiogroup" aria-label={l.version}>
          {COLOUR_VERSIONS.map((version) => (
            <label key={version} className={styles.versionCard}>
              <input type="radio" name="colourVersion" checked={values.colourVersion === version} onChange={() => set("colourVersion", l.version)(version)} />
              <strong>{t.settings.colourVersions[version]}</strong>
              <span className="hint">{l.versionIdeas[version]}</span>
            </label>
          ))}
        </div>
      </Group>

      <Group title={l.extras} summary={[values.stripe ? l.stripe : null, values.colourFilter ? l.filter : null].filter(Boolean).join(", ") || undefined} onReset={reset(l.extras, ["stripe", "colourFilter"])}>
        <Switch label={l.stripe} hint={l.stripeHint} checked={values.stripe} onChange={set("stripe", l.stripe)} />
        <Switch label={l.filter} hint={l.filterHint} checked={values.colourFilter} onChange={set("colourFilter", l.filter)} />
      </Group>

      <Group title={l.room} summary={t.room.sets[values.room.set]} onReset={reset(l.room, ["room"])}>
        <p className="hint">{l.roomHint}</p>
        <RoomControls room={values.room} onChange={(label, room, group) => history.change(b.steps.edit(label), (v) => ({ ...v, room }), group)} />
      </Group>

      <Group title={l.worksWalls} onReset={reset(l.worksWalls, ["allWorksWalls"])}>
        <p className="hint">{l.worksWallsHint}</p>
        <SurfaceWallsControl walls={values.allWorksWalls} version={values.colourVersion} onChange={set("allWorksWalls", l.worksWalls)} />
      </Group>

      <Group title={l.search} summary={values.searchVisible ? l.searchVisible : undefined} onReset={reset(l.search, ["searchVisible"])}>
        <Switch label={l.searchVisible} hint={l.searchHint} checked={values.searchVisible} onChange={set("searchVisible", l.searchVisible)} />
      </Group>

      <Group title={b.versions.title} summary={look.versions.length ? String(look.versions.length) : undefined} open={Boolean(doc.looking)}>
        <VersionList versions={look.versions} liveId={look.liveVersionId} looking={doc.looking?.id ?? null} onLook={doc.setLooking} onRestore={doc.restore} />
      </Group>
    </EditorLayout>
  );
}
