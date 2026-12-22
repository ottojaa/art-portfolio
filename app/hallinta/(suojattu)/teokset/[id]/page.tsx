import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice } from "@/components/cms/notice";
import { Picture } from "@/components/picture";
import { getArtworkForCms } from "@/lib/artworks/repo";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES } from "@/lib/photos/families";
import {
  binArtworkAction,
  binPhotoAction,
  makeMainPhotoAction,
  recropPhotoAction,
  saveArtworkAction,
  setArtworkStatusAction
} from "../../../_actions/artworks";

const KNOWN_MEDIA = Object.keys(t.artwork.knownMedia);
const CORNERS = ["tl", "tr", "br", "bl"] as const;

// The plain artwork form. The real CMS (item 4) replaces this page; it only has to work.
export default cmsPage(async ({ params, searchParams }) => {
  const { id } = await params;
  const found = typeof id === "string" ? await getArtworkForCms(db(), id).catch(() => undefined) : undefined;
  if (!found) notFound();
  const { artwork: a, photos } = found;
  const main = photos.find((photo) => photo.is_main && !photo.deleted_at);
  const otherMedia = a.media.filter((m) => !KNOWN_MEDIA.includes(m));
  const colourChoice = (family: string) =>
    a.colours_added.includes(family) ? "on" : a.colours_removed.includes(family) ? "off" : "auto";

  return (
    <>
      <h1>{a.title}</h1>
      <Notice search={await searchParams} />
      <p>
        {t.artwork.status}: {t.artwork.statuses[a.status]}
        {a.status === "published" ? (
          <>
            {" · "}
            <Link href={`/teokset/${a.slug}`}>{t.cms.view}</Link>
          </>
        ) : null}
      </p>
      <form action={setArtworkStatusAction}>
        <input type="hidden" name="id" value={a.id} />
        {(["draft", "published", "hidden"] as const).map((status) => (
          <button key={status} name="status" value={status} disabled={a.status === status}>
            {t.artwork.statuses[status]}
          </button>
        ))}
      </form>

      <form action={saveArtworkAction}>
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="revision" value={a.revision} />
        <p><label>{t.artwork.title} <input name="title" defaultValue={a.title} required maxLength={200} /></label></p>
        <p><label>{t.artwork.year} <input name="year" inputMode="numeric" defaultValue={a.year ?? ""} /></label></p>
        <p>
          <label>{t.artwork.widthCm} <input name="widthCm" inputMode="decimal" defaultValue={a.width_cm ?? ""} /></label>{" "}
          <label>{t.artwork.heightCm} <input name="heightCm" inputMode="decimal" defaultValue={a.height_cm ?? ""} /></label>
        </p>
        <p>
          <label>
            {t.artwork.support}{" "}
            <select name="support" defaultValue={a.support}>
              {Object.entries(t.artwork.supports).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>{" "}
          <label>{t.artwork.supportOther} <input name="supportOther" defaultValue={a.support_other ?? ""} /></label>
        </p>
        <fieldset>
          <legend>{t.artwork.media}</legend>
          {Object.entries(t.artwork.knownMedia).map(([value, label]) => (
            <label key={value}>
              <input type="checkbox" name="media" value={value} defaultChecked={a.media.includes(value)} /> {label}{" "}
            </label>
          ))}
          <p><label>{t.artwork.otherMedia} <input name="otherMedia" defaultValue={otherMedia.join(", ")} /></label></p>
          <p>{t.artwork.mediaHint}</p>
        </fieldset>
        <p>
          <label>
            {t.artwork.frame} <input name="frame" list="frame-kinds" defaultValue={a.frame ?? ""} placeholder={t.artwork.frameNone} />
          </label>
          <datalist id="frame-kinds">
            {Object.keys(t.artwork.frameKinds).map((kind) => <option key={kind} value={kind} />)}
          </datalist>{" "}
          <label>{t.artwork.frameWidthCm} <input name="frameWidthCm" inputMode="decimal" defaultValue={a.frame_width_cm ?? ""} /></label>
        </p>
        <p>
          <label>
            {t.artwork.glazing}{" "}
            <select name="glazing" defaultValue={a.glazing}>
              {Object.entries(t.artwork.glazings).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label><input type="checkbox" name="mat" defaultChecked={a.mat} /> {t.artwork.mat}</label>{" "}
          <label>{t.artwork.matWidthCm} <input name="matWidthCm" inputMode="decimal" defaultValue={a.mat_width_cm ?? ""} /></label>
        </p>
        <p><label><input type="checkbox" name="hangsBothWays" defaultChecked={a.hangs_both_ways} /> {t.artwork.hangsBothWays}</label></p>
        <fieldset>
          <legend>{t.artwork.colours}</legend>
          <p>{t.artwork.coloursFound}: {(main?.colours ?? []).map((c) => t.colours[c as keyof typeof t.colours] ?? c).join(", ") || "–"}</p>
          {COLOUR_FAMILIES.map((family) => (
            <label key={family}>
              {t.colours[family]}{" "}
              <select name={`colour:${family}`} defaultValue={colourChoice(family)}>
                <option value="auto">{t.artwork.colourChoice.auto}</option>
                <option value="on">{t.artwork.colourChoice.on}</option>
                <option value="off">{t.artwork.colourChoice.off}</option>
              </select>{" "}
            </label>
          ))}
        </fieldset>
        <p><label>{t.artwork.colourNote}<br /><textarea name="colourNote" defaultValue={a.colour_note} rows={2} cols={60} /></label></p>
        <p><label>{t.artwork.description}<br /><textarea name="description" defaultValue={a.description} rows={6} cols={60} /></label></p>
        <p><label>{t.artwork.wallColour} <input name="wallColour" defaultValue={a.wall_colour ?? ""} placeholder="#rrggbb" /></label></p>
        <p>
          <label><input type="checkbox" name="given" defaultChecked={a.given} /> {t.artwork.given}</label>{" "}
          <label>{t.artwork.givenTo} <input name="givenTo" defaultValue={a.given_to ?? ""} /></label> {t.artwork.givenToHint}
        </p>
        <button type="submit">{t.cms.save}</button>
      </form>

      <h2>{t.cms.photos}</h2>
      <ul>
        {photos.filter((photo) => !photo.deleted_at).map((photo) => (
          <li key={photo.id}>
            {photo.rendition_id && photo.files ? (
              <Picture renditionId={photo.rendition_id} files={photo.files} width={200} height={150} lqip={photo.lqip ?? ""} alt="" sizes="200px" />
            ) : null}
            <p>
              {photo.is_main ? `${t.photo.main} · ` : ""}
              {photo.original_filename} · {t.photo.originalSize(photo.width, photo.height)}
            </p>
            {photo.is_main ? null : (
              <form action={makeMainPhotoAction}>
                <input type="hidden" name="artworkId" value={a.id} />
                <input type="hidden" name="photoId" value={photo.id} />
                <button type="submit">{t.photo.makeMain}</button>
              </form>
            )}
            <form action={recropPhotoAction}>
              <input type="hidden" name="artworkId" value={a.id} />
              <input type="hidden" name="photoId" value={photo.id} />
              {CORNERS.map((corner, i) => (
                <label key={corner}>
                  {t.photo.corner[corner]}{" "}
                  <input name={corner} size={10} defaultValue={photo.corners ? `${photo.corners[i]!.x},${photo.corners[i]!.y}` : ""} />{" "}
                </label>
              ))}
              <button type="submit">{t.photo.recrop}</button>
            </form>
            <form action={binPhotoAction}>
              <input type="hidden" name="artworkId" value={a.id} />
              <input type="hidden" name="photoId" value={photo.id} />
              <input type="hidden" name="inBin" value="1" />
              <button type="submit">{t.cms.delete}</button>
            </form>
          </li>
        ))}
      </ul>

      <h3>{t.photo.upload}</h3>
      <form method="post" action={`/api/hallinta/teokset/${a.id}/kuvat`} encType="multipart/form-data">
        <p>
          <label>
            {t.photo.file} <input type="file" name="kuva" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" required />
          </label>
        </p>
        <fieldset>
          <legend>{t.photo.corners}</legend>
          <p>{t.photo.cornersHint}</p>
          {CORNERS.map((corner) => (
            <label key={corner}>
              {t.photo.corner[corner]} <input name={corner} size={10} placeholder="x,y" />{" "}
            </label>
          ))}
        </fieldset>
        <button type="submit">{t.photo.upload}</button>
      </form>

      <form action={binArtworkAction}>
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="inBin" value="1" />
        <button type="submit">{t.cms.delete}</button>
      </form>
    </>
  );
});
