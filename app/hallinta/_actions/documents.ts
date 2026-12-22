"use server";

import { redirect } from "next/navigation";
import { blockDefinition } from "@/blocks";
import { cmsAction } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { newBlock } from "@/lib/documents/blocks";
import { ROOM_PROPS, roomSettings, surfaceWalls, type PageContent, type SiteSettings } from "@/lib/documents/content";
import { binPage, createPage, getDocumentForCms, publish, restoreVersion, saveDraft } from "@/lib/documents/repo";
import { ConflictError } from "@/lib/errors";

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

function editorPath(kind: string, id: string) {
  return kind === "settings" ? "/hallinta/asetukset" : `/hallinta/sivut/${id}`;
}

/** Saves a draft (and with "publish", makes it public); a save from a stale tab is refused, not merged. */
async function saveAndMaybePublish(id: string, kind: string, revision: number, content: unknown, publishToo: boolean, userId: string) {
  let query = "?viesti=tallennettu";
  try {
    const saved = await saveDraft(db(), id, revision, content);
    if (publishToo) {
      await publish(db(), [{ id, revision: saved }], userId);
      query = "?viesti=julkaistu";
    }
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    query = "?virhe=ristiriita";
  }
  redirect(editorPath(kind, id) + query);
}

export const createPageAction = cmsAction(async (_session, form: FormData) => {
  const id = await createPage(db(), field(form, "title").trim() || t.cms.newPageTitle);
  redirect(`/hallinta/sivut/${id}`);
});

/** The plain page form: the title, each block's fields, and one operation (add, move, remove, publish). */
export const savePageAction = cmsAction(async (session, form: FormData) => {
  const id = field(form, "id");
  const loaded = await getDocumentForCms(db(), { id });
  if (!loaded || loaded.document.kind === "settings") redirect("/hallinta/sivut");
  const draft = loaded.draft as PageContent;
  // Only the fields the form shows are changed; anything else a block stores is kept as it is.
  const blocks = draft.blocks.map((block) => {
    const definition = blockDefinition(block.type);
    if (!definition || form.get(`${block.id}.present`) === null) return block;
    const props = { ...(block.props as Record<string, unknown>) };
    for (const f of definition.fields) {
      const value = field(form, `${block.id}.${f.name}`).replace(/\r\n?/g, "\n");
      props[f.name] = f.kind === "number" ? Number(value) : value;
    }
    return { ...block, props };
  });
  const [op, arg] = field(form, "op").split(":");
  const index = blocks.findIndex((block) => block.id === arg);
  if (op === "add" && arg) {
    const block = newBlock(arg);
    if (block) blocks.push(block);
  } else if ((op === "up" || op === "down") && index !== -1) {
    const to = index + (op === "up" ? -1 : 1);
    if (to >= 0 && to < blocks.length) [blocks[index], blocks[to]] = [blocks[to]!, blocks[index]!];
  } else if (op === "remove" && index !== -1) {
    blocks.splice(index, 1);
  }
  const content: PageContent = { title: field(form, "title"), blocks };
  await saveAndMaybePublish(id, loaded.document.kind, Number(field(form, "revision")), content, op === "publish", session.userId);
});

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const saveSettingsAction = cmsAction(async (session, form: FormData) => {
  const id = field(form, "id");
  const content: SiteSettings = {
    siteName: field(form, "siteName"),
    artist: field(form, "artist"),
    colourVersion: field(form, "colourVersion") as SiteSettings["colourVersion"],
    stripe: form.get("stripe") === "on",
    colourFilter: form.get("colourFilter") === "on",
    room: roomSettings.parse({
      set: field(form, "roomSet"),
      wall: field(form, "roomWallColour") || "sivu",
      props: ROOM_PROPS.filter((prop) => form.getAll("roomProps").includes(prop))
    }),
    allWorksWalls: surfaceWalls.parse(safeJson(field(form, "allWorksWalls"))),
    searchVisible: form.get("searchVisible") === "on"
  };
  await saveAndMaybePublish(id, "settings", Number(field(form, "revision")), content, field(form, "op") === "publish", session.userId);
});

export const restoreVersionAction = cmsAction(async (_session, form: FormData) => {
  const id = field(form, "id");
  const kind = field(form, "kind");
  let query = "?viesti=palautettu";
  try {
    await restoreVersion(db(), id, field(form, "versionId"), Number(field(form, "revision")));
  } catch (error) {
    if (!(error instanceof ConflictError)) throw error;
    query = "?virhe=ristiriita";
  }
  redirect(editorPath(kind, id) + query);
});

export const binPageAction = cmsAction(async (_session, form: FormData) => {
  const inBin = field(form, "inBin") === "1";
  await binPage(db(), field(form, "id"), inBin);
  redirect(inBin ? "/hallinta/sivut?viesti=roskakoriin" : "/hallinta/roskakori?viesti=palautettu");
});
