"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cmsAction, publicAction, SIGN_IN_PATH } from "@/lib/auth/guard";
import { passwordProblem } from "@/lib/auth/password";
import { checkCurrentPassword, DEVICE_COOKIE, endSession, SESSION_COOKIE, SESSION_DAYS, setPassword } from "@/lib/auth/sessions";
import { signIn } from "@/lib/auth/sign-in";
import { db } from "@/lib/db";
import { clientIp, isProduction } from "@/lib/request";

const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: isProduction(), path: "/", maxAge: SESSION_DAYS * 86400 };

// The one public action of the CMS: signing in.
export const signInAction = publicAction(async (form: FormData) => {
  const jar = await cookies();
  const requestHeaders = await headers();
  const result = await signIn(db(), {
    username: String(form.get("username") ?? ""),
    password: String(form.get("password") ?? ""),
    ip: clientIp(requestHeaders),
    deviceToken: jar.get(DEVICE_COOKIE)?.value,
    userAgent: requestHeaders.get("user-agent")
  });
  if (!result.ok) {
    redirect(result.reason === "wait" ? `${SIGN_IN_PATH}?odota=${result.seconds}` : `${SIGN_IN_PATH}?virhe=1`);
  }
  jar.set(SESSION_COOKIE, result.sessionToken, cookieOptions);
  jar.set(DEVICE_COOKIE, result.deviceToken, { ...cookieOptions, maxAge: 5 * 365 * 86400 });
  redirect("/hallinta");
});

export const signOutAction = cmsAction(async () => {
  const jar = await cookies();
  await endSession(db(), jar.get(SESSION_COOKIE)?.value);
  jar.delete(SESSION_COOKIE);
  redirect(SIGN_IN_PATH);
});

/** A new password ends every other session; this one stays signed in. */
export const changePasswordAction = cmsAction(async (session, form: FormData) => {
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (!(await checkCurrentPassword(db(), session.userId, current))) redirect("/hallinta/salasana?virhe=nykyinen");
  if (passwordProblem(next)) redirect("/hallinta/salasana?virhe=lyhyt");
  if (next !== String(form.get("repeat") ?? "")) redirect("/hallinta/salasana?virhe=eri");
  await setPassword(db(), session.userId, next, session.sessionId);
  redirect("/hallinta/salasana?viesti=vaihdettu");
});
