"use client";

// The page editor: her page as visitors will see it, and the panel that changes it. Tap a section (on the page or in
// the list) to open its settings; add, move, copy, hide and remove sections; everything saves itself as a draft,
// can be undone, and goes public with Julkaise.
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { HeroProps } from "@/blocks/hero";
import type { NavPage } from "@/components/public/site-header";
import { framePath } from "@/components/preview/protocol";
import { blockName, pageChanges, settingsChangeCount } from "@/lib/documents/changes";
import { newBlock, resolveBlock } from "@/lib/documents/blocks";
import { pageContent, type PageContent, type SiteSettings, type StoredBlock } from "@/lib/documents/content";
import { t, te } from "@/lib/labels";
import { renderBlockList } from "@/lib/public/render-blocks";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";
import { ConfirmDialog } from "../confirm-dialog";
import { Icon } from "../icons";
import { Check, TextField } from "../editor/fields";
import { HeroForm, HighlightForm, RecentForm, StripForm, TextForm, type FormContext } from "./block-forms";
import { Group } from "./controls";
import { ConflictChoice, EditorHead, EditorLayout, PageFrame, PublishDialog, SaveLine, UndoRedo, VersionList, type VersionEntry } from "./editor-shell";
import { SectionList, SectionMenu, SectionPicker } from "./sections";
import { useDocumentDraft } from "./use-document";
import styles from "./builder.module.css";

const b = te.builder;

export interface PageEditorProps {
  page: {
    id: string;
    kind: "home" | "page";
    slug: string;
    revision: number;
    draft: PageContent;
    published: PageContent | null;
    liveVersionId: string | null;
    versions: VersionEntry[];
  };
  look: { id: string; revision: number; draft: SiteSettings; published: SiteSettings | null; defaults: SiteSettings };
  /** Every page outside the bin, in menu order, as drafted. */
  pages: (NavPage & { id: string; inMenu: boolean })[];
  works: PublicArtworkCard[];
  newest: PublicArtworkCard[];
}

const copyOf = (block: StoredBlock): StoredBlock => ({ ...structuredClone(block), id: crypto.randomUUID() });

export function PageEditor({ page, look, pages, works, newest }: PageEditorProps) {
  const router = useRouter();
  const doc = useDocumentDraft<PageContent>({ id: page.id, revision: page.revision, draft: page.draft, published: page.published, parse: (v) => pageContent.parse(v ?? {}) });
  const { form, history } = doc;
  const values = doc.values;
  const isHome = page.kind === "home";
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [withLook, setWithLook] = useState(true);
  const [announcement, setAnnouncement] = useState("");

  const site: SiteData = useMemo(() => ({ settings: look.draft, works, newest }), [look.draft, works, newest]);
  const menu = useMemo(
    () => pages.map((p) => (p.id === page.id ? { ...p, title: values.title || p.slug, inMenu: values.inMenu } : p)).filter((p) => p.inMenu).map(({ slug, title }) => ({ slug, title })),
    [pages, page.id, values.title, values.inMenu]
  );
  const shown = doc.lookingContent ?? values;
  const message = useMemo(() => ({ settings: look.draft, menu, content: shown, selected: doc.looking ? null : selected }), [look.draft, menu, shown, selected, doc.looking]);

  const blocks = values.blocks;
  // Sections the page leaves out for now, for want of works to show in them.
  const resting = useMemo(() => {
    const drawn = new Set(renderBlockList(blocks, site).map((block) => block.id));
    return new Set(blocks.filter((block) => !block.hidden && !drawn.has(block.id) && resolveBlock(block).ok).map((block) => block.id));
  }, [blocks, site]);
  const selectedBlock = blocks.find((block) => block.id === selected) ?? null;
  const lookChanges = settingsChangeCount(look.published, look.draft, look.defaults);
  const changes = pageChanges(page.published ? doc.published : null, values, isHome);
  const nothingToPublish = Boolean(doc.published) && changes[0] === b.changes.none && lookChanges === 0;

  const setBlocks = (label: string, update: (blocks: StoredBlock[]) => StoredBlock[], group?: string) =>
    history.change(label, (v) => ({ ...v, blocks: update(v.blocks) }), group);
  const say = (text: string) => setAnnouncement(text);

  const actions = {
    select: (id: string) => setSelected(id),
    move: (order: string[], id: string) => {
      const block = blocks.find((x) => x.id === id);
      setBlocks(b.steps.move(block ? blockName(block) : ""), (list) => order.map((x) => list.find((y) => y.id === x)!).filter(Boolean));
    },
    copy: (id: string) => {
      const block = blocks.find((x) => x.id === id);
      if (!block) return;
      const copy = copyOf(block);
      setBlocks(b.steps.copy(blockName(block)), (list) => {
        const i = list.findIndex((x) => x.id === id);
        return [...list.slice(0, i + 1), copy, ...list.slice(i + 1)];
      });
      setSelected(copy.id);
      say(b.copied(blockName(block)));
    },
    toggleHidden: (id: string) => {
      const block = blocks.find((x) => x.id === id);
      if (!block) return;
      setBlocks((block.hidden ? b.steps.show : b.steps.hide)(blockName(block)), (list) => list.map((x) => (x.id === id ? { ...x, hidden: !x.hidden || undefined } : x)));
    },
    remove: (id: string) => setRemoving(id)
  };

  function add(type: string) {
    const block = newBlock(type);
    setAdding(false);
    if (!block) return;
    setBlocks(b.steps.add(blockName(block)), (list) => [...list, block]);
    setSelected(block.id);
    say(b.added(blockName(block)));
  }

  function confirmRemove() {
    const block = blocks.find((x) => x.id === removing);
    setRemoving(null);
    if (!block) return;
    setBlocks(b.steps.remove(blockName(block)), (list) => list.filter((x) => x.id !== block.id));
    if (selected === block.id) setSelected(null);
    say(b.steps.remove(blockName(block)));
  }

  async function publish() {
    const ok = await doc.publish(withLook && lookChanges ? [{ id: look.id, revision: look.revision }] : []);
    if (ok) setPublishing(false);
  }

  async function openPreview() {
    await form.flush();
    router.push(`/hallinta/esikatselu?polku=${encodeURIComponent(isHome ? "/" : `/${page.slug}`)}&takaisin=${encodeURIComponent(`/hallinta/sivut/${page.id}`)}`);
  }

  const title = isHome ? b.home : values.title || t.cms.untitled;
  const head = (
    <EditorHead
      back="/hallinta/sivut"
      backLabel={b.backToPages}
      title={title}
      primary={
        <button type="button" className="primary" onClick={() => setPublishing(true)} disabled={nothingToPublish || form.status === "conflict" || doc.busy}>
          {doc.busy ? b.publish.busy : b.publish.button}
        </button>
      }
      actions={
        <>
          <UndoRedo history={history} announce={say} />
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
    <>
      <EditorLayout
        label={b.panel}
        head={head}
        overlays={
          <>
            <SectionPicker open={adding} onPick={add} onClose={() => setAdding(false)} />
            <ConfirmDialog
              open={removing !== null}
              title={b.removeTitle(blocks.find((x) => x.id === removing) ? blockName(blocks.find((x) => x.id === removing)!) : "")}
              confirm={b.removeDo}
              cancel={b.cancel}
              tone="danger"
              onConfirm={confirmRemove}
              onCancel={() => setRemoving(null)}
            >
              <p>{b.removeBody}</p>
            </ConfirmDialog>
            <PublishDialog
              open={publishing}
              lines={changes}
              busy={doc.busy}
              onConfirm={publish}
              onCancel={() => setPublishing(false)}
              extra={
                lookChanges ? (
                  <Check label={b.publish.alsoLook(lookChanges)} hint={b.publish.alsoLookHint} checked={withLook} onChange={setWithLook} />
                ) : null
              }
            />
          </>
        }
        frame={<PageFrame src={`${framePath(isHome ? "/" : `/${page.slug}`)}?muokkaa=1`} message={message} onSelect={(id) => setSelected(id)} />}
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
        {selectedBlock && !doc.looking ? (
          <BlockPanel
            block={selectedBlock}
            site={site}
            resting={resting.has(selectedBlock.id)}
            onBack={() => setSelected(null)}
            onChange={(label, update, group) =>
              setBlocks(label, (list) => list.map((x) => (x.id === selectedBlock.id ? { ...x, props: update(resolvedProps(x)) } : x)), group)
            }
            menu={
              <SectionMenu
                label={blockName(selectedBlock)}
                hidden={Boolean(selectedBlock.hidden)}
                onCopy={() => actions.copy(selectedBlock.id)}
                onToggle={() => actions.toggleHidden(selectedBlock.id)}
                onRemove={() => actions.remove(selectedBlock.id)}
              />
            }
          />
        ) : (
          <>
            {isHome ? (
              <p className="hint">{b.page.homeNote}</p>
            ) : (
              <Group title={b.page.title} summary={values.inMenu ? b.page.inMenu : undefined} open={!values.title || !doc.published}>
                <TextField label={b.page.name} hint={b.page.nameHint} value={values.title} onChange={(v) => history.change(b.steps.edit(b.page.name), (c) => ({ ...c, title: v }), "title")} />
                <Check label={b.page.inMenu} hint={b.page.inMenuHint} checked={values.inMenu} onChange={(v) => history.change(b.steps.edit(b.page.inMenu), (c) => ({ ...c, inMenu: v }))} />
                <p className="hint">
                  {b.page.address}: /{page.slug}
                </p>
              </Group>
            )}
            <section className={styles.block} aria-labelledby="osiot">
              <h2 id="osiot" className={styles.blockTitle}>
                {b.sections}
              </h2>
              <p className="hint">{isHome && resting.size && !works.length ? b.noWorksYet : b.sectionsHint}</p>
              <SectionList blocks={blocks} selected={selected} resting={works.length ? resting : undefined} actions={actions} />
              <button type="button" className={styles.addButton} onClick={() => setAdding(true)}>
                <Icon name="plus" />
                {b.addSection}
              </button>
            </section>
            <Group title={b.versions.title} summary={page.versions.length ? String(page.versions.length) : undefined} open={Boolean(doc.looking)}>
              <VersionList versions={page.versions} liveId={page.liveVersionId} looking={doc.looking?.id ?? null} onLook={doc.setLooking} onRestore={doc.restore} />
            </Group>
          </>
        )}
      </EditorLayout>
    </>
  );
}

const resolvedProps = (block: StoredBlock) => {
  const resolved = resolveBlock(block);
  return (resolved.ok ? resolved.props : block.props ?? {}) as Record<string, unknown>;
};

/** One section's settings. */
function BlockPanel({
  block,
  site,
  resting,
  onBack,
  onChange,
  menu
}: {
  block: StoredBlock;
  site: SiteData;
  /** Not on the page right now: no works for it to show. */
  resting: boolean;
  onBack: () => void;
  onChange: FormContext["change"];
  menu: React.ReactNode;
}) {
  const resolved = resolveBlock(block);
  const ctx: FormContext = { blockId: block.id, site, version: site.settings.colourVersion, change: onChange };
  const defaults = resolved.ok ? (resolved.definition.schema.parse({}) as Record<string, unknown>) : {};
  const props = resolvedProps(block);
  return (
    <section className={styles.block} aria-labelledby={`osio-${block.id}`}>
      <button type="button" className={`quiet ${styles.backToList}`} onClick={onBack}>
        <Icon name="left" size={20} />
        {b.allSections}
      </button>
      <div className={styles.blockHead}>
        <h2 id={`osio-${block.id}`} className={styles.blockTitle}>
          {blockName(block)}
        </h2>
        {menu}
      </div>
      {block.hidden ? <p className={styles.warn}>{b.hiddenNote}</p> : null}
      {resting ? <p className="hint">{b.notDrawn}</p> : null}
      {!resolved.ok ? (
        <p className="alert">{b.broken}</p>
      ) : block.type === "hero" ? (
        <HeroForm ctx={ctx} props={props as HeroProps} />
      ) : block.type === "teksti" ? (
        <TextForm ctx={ctx} props={props} defaults={defaults} />
      ) : block.type === "viimeksi-lisatyt" ? (
        <RecentForm ctx={ctx} props={props} defaults={defaults} />
      ) : block.type === "kokonaisuus" ? (
        <HighlightForm ctx={ctx} props={props} defaults={defaults} />
      ) : block.type === "kaikki-teokset" ? (
        <StripForm ctx={ctx} props={props} defaults={defaults} />
      ) : null}
    </section>
  );
}
