import { redirect } from "next/navigation";
import { Notice } from "@/components/cms/notice";
import { currentSession, publicPage } from "@/lib/auth/guard";
import { t } from "@/lib/labels";
import { signInAction } from "../_actions/auth";

export const metadata = { title: t.signIn.title };

// The CMS's only public page.
export default publicPage(async ({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) => {
  if (await currentSession()) redirect("/hallinta");
  return (
    <main>
      <h1>{t.signIn.title}</h1>
      <Notice search={await searchParams} />
      <form action={signInAction}>
        <p>
          <label>
            {t.signIn.username} <input name="username" autoComplete="username" required />
          </label>
        </p>
        <p>
          <label>
            {t.signIn.password} <input name="password" type="password" autoComplete="current-password" required />
          </label>
        </p>
        <button type="submit">{t.signIn.submit}</button>
      </form>
    </main>
  );
});
