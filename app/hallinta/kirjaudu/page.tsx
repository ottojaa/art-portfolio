import { redirect } from "next/navigation";
import { Notice } from "@/components/cms/notice";
import { currentSession, publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { publicSettings } from "@/lib/public/queries";
import { signInAction } from "../_actions/auth";
import styles from "./sign-in.module.css";
import "@/components/cms/cms.css";

export const metadata = { title: t.signIn.title };

// The CMS's only public page.
export default publicPage(async ({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) => {
  if (await currentSession()) redirect("/hallinta");
  const settings = await publicSettings(db());
  return (
    <div className={`cms ${styles.page}`}>
      <main className={styles.card}>
        <p className={styles.site}>{settings.siteName}</p>
        <h1>{t.signIn.title}</h1>
        <p className={styles.lead}>{t.studio.signIn.lead}</p>
        <Notice search={await searchParams} />
        <form action={signInAction} className={styles.form}>
          <label>
            {t.signIn.username}
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
          </label>
          <label>
            {t.signIn.password}
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button type="submit">{t.signIn.submit}</button>
        </form>
        <p className="hint">{t.studio.signIn.remembered}</p>
      </main>
    </div>
  );
});
