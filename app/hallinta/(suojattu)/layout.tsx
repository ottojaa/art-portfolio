import Link from "next/link";
import { cmsLayout } from "@/lib/auth/guard";
import { t } from "@/lib/labels";
import { signOutAction } from "../_actions/auth";

export const metadata = { title: t.cms.title, robots: { index: false, follow: false } };

// The pages below check the session themselves too; this only keeps the navigation from showing to anyone else.
export default cmsLayout(async ({ children, session }) => (
  <>
    <header>
      <nav>
        <Link href="/hallinta">{t.cms.title}</Link> · <Link href="/hallinta/teokset">{t.cms.artworks}</Link> ·{" "}
        <Link href="/hallinta/sivut">{t.cms.pages}</Link> · <Link href="/hallinta/asetukset">{t.cms.settings}</Link> ·{" "}
        <Link href="/hallinta/sydamet">{t.cms.hearts}</Link> · <Link href="/hallinta/roskakori">{t.cms.bin}</Link> ·{" "}
        <Link href="/hallinta/salasana">{t.password.title}</Link> · <Link href="/">{t.cms.publicSite}</Link>
      </nav>
      <form action={signOutAction}>
        {t.cms.signedInAs(session.username)} <button type="submit">{t.signIn.signOut}</button>
      </form>
    </header>
    <main>{children}</main>
  </>
));
