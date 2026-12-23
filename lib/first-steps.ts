// The first steps on the CMS's first page: the first painting, the site's name, the home page. A step is done once
// visitors can see it (published), and says so when it only waits for Julkaise. The list goes for good when all three
// are done, or when she closes it.
import type { Db } from "@/lib/db";
import { isNamed, type SiteSettings } from "@/lib/documents/content";
import { documentForEditor, ensureCoreDocuments, HOME_SLUG, SETTINGS_SLUG } from "@/lib/documents/repo";

export interface FirstSteps {
  /** `draft`: a work she has started and not published yet. */
  painting: { done: boolean; draft: { id: string; title: string } | null };
  name: { done: boolean; waiting: boolean };
  home: { id: string; done: boolean; waiting: boolean };
}

/** The steps as they are now, or null once they are all done or closed. */
export async function firstSteps(db: Db, userId: string): Promise<FirstSteps | null> {
  const user = await db.selectFrom("users").select("first_steps_closed_at").where("id", "=", userId).executeTakeFirstOrThrow();
  if (user.first_steps_closed_at) return null;
  await ensureCoreDocuments(db);
  const [works, look, home] = await Promise.all([
    db.selectFrom("artworks").select(["id", "title", "status"]).where("deleted_at", "is", null).orderBy("created_at", "desc").execute(),
    documentForEditor(db, { slug: SETTINGS_SLUG }),
    documentForEditor(db, { slug: HOME_SLUG })
  ]);
  const published = works.some((w) => w.status === "published");
  const draft = works.find((w) => w.status === "draft");
  const steps: FirstSteps = {
    painting: { done: published, draft: !published && draft ? { id: draft.id, title: draft.title } : null },
    name: { done: isNamed(look!.published as SiteSettings | null), waiting: isNamed(look!.draft as SiteSettings) },
    home: { id: home!.id, done: home!.published !== null, waiting: home!.revision > 1 }
  };
  if (!steps.painting.done || !steps.name.done || !steps.home.done) return steps;
  // Done is done, for every account: hiding her only painting later doesn't bring the list back.
  await db.updateTable("users").set({ first_steps_closed_at: new Date() }).where("first_steps_closed_at", "is", null).execute();
  return null;
}

export async function closeFirstSteps(db: Db, userId: string) {
  await db.updateTable("users").set({ first_steps_closed_at: new Date() }).where("id", "=", userId).execute();
}
