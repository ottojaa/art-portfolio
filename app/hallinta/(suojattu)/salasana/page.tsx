import { Notice } from "@/components/cms/notice";
import { cmsPage } from "@/lib/auth/guard";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { t } from "@/lib/labels";
import { changePasswordAction } from "../../_actions/auth";

export default cmsPage(async ({ searchParams }) => (
  <>
    <h1>{t.password.title}</h1>
    <Notice search={await searchParams} />
    <form action={changePasswordAction}>
      <p><label>{t.password.current} <input name="current" type="password" autoComplete="current-password" required /></label></p>
      <p><label>{t.password.next} <input name="next" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required /></label></p>
      <p><label>{t.password.repeat} <input name="repeat" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required /></label></p>
      <button type="submit">{t.password.submit}</button>
    </form>
  </>
));
