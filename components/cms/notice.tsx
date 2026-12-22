import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password";
import { t } from "@/lib/labels";

type Search = Record<string, string | string[] | undefined>;

const messages: Record<string, string> = {
  tallennettu: t.cms.saved,
  julkaistu: t.cms.published,
  kuva: t.cms.photoAdded,
  roskakoriin: t.cms.movedToBin,
  palautettu: t.cms.restored,
  vaihdettu: t.password.done,
  suoristettu: t.studio.crop.done,
  suoristettuOdottaa: t.studio.crop.donePending,
  luonnokset: t.studio.upload.madeDrafts,
  annettu: t.cms.saved
};

/** Error codes of the CMS forms. They share the address with the photo error codes, so none may reuse one. */
export const formErrors: Record<string, string> = {
  ristiriita: t.cms.conflict,
  mitat: t.cms.publishNeedsSize,
  kentat: t.cms.invalid,
  nykyinen: t.password.wrongCurrent,
  lyhyt: t.password.tooShort(MIN_PASSWORD_LENGTH),
  eri: t.password.mismatch,
  "1": t.signIn.wrong
};

const errors: Record<string, string> = { ...t.photo.errors, ...formErrors };

const all = (value: string | string[] | undefined) => (Array.isArray(value) ? value : value ? [value] : []);

/** The outcome of the last action, which the actions pass back in the address. */
export function Notice({ search }: { search: Search }) {
  const lines = [
    ...all(search.virhe).map((code) => ({ role: "alert", text: errors[code] ?? t.photo.errors.tuntematon })),
    ...all(search.varoitus).map((code) => ({ role: "status", text: t.photo.warnings[code as keyof typeof t.photo.warnings] ?? "" })),
    ...all(search.viesti).map((code) => ({ role: "status", text: messages[code] ?? "" })),
    ...all(search.odota).map((seconds) => ({ role: "alert", text: t.signIn.wait(Number(seconds) || 1) }))
  ].filter((line) => line.text);
  return lines.map((line, i) => (
    <p key={i} role={line.role} className="notice">
      {line.text}
    </p>
  ));
}
