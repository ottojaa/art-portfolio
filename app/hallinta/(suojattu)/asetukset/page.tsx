import { Notice } from "@/components/cms/notice";
import { Versions } from "@/components/cms/versions";
import { cmsPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { ROOM_PROPS, ROOM_SET_PROPS, type SiteSettings } from "@/lib/documents/content";
import { ensureCoreDocuments, getDocumentForCms, SETTINGS_SLUG } from "@/lib/documents/repo";
import { t } from "@/lib/labels";
import { saveSettingsAction } from "../../_actions/documents";

export default cmsPage(async ({ searchParams }) => {
  await ensureCoreDocuments(db());
  const loaded = (await getDocumentForCms(db(), { slug: SETTINGS_SLUG }))!;
  const settings = loaded.draft as SiteSettings;
  const { document } = loaded;
  return (
    <>
      <h1>{t.cms.settings}</h1>
      <Notice search={await searchParams} />
      {loaded.hasUnpublishedChanges ? <p>{t.cms.unpublishedChanges}</p> : null}
      <form action={saveSettingsAction}>
        <input type="hidden" name="id" value={document.id} />
        <input type="hidden" name="revision" value={document.draft_revision} />
        <p><label>{t.settings.siteName} <input name="siteName" defaultValue={settings.siteName} required maxLength={100} /></label></p>
        <p><label>{t.settings.artist} <input name="artist" defaultValue={settings.artist} maxLength={100} /></label></p>
        <p>
          <label>
            {t.settings.colourVersion}{" "}
            <select name="colourVersion" defaultValue={settings.colourVersion}>
              {Object.entries(t.settings.colourVersions).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </p>
        <p><label><input type="checkbox" name="stripe" defaultChecked={settings.stripe} /> {t.settings.stripe}</label></p>
        <p><label><input type="checkbox" name="colourFilter" defaultChecked={settings.colourFilter} /> {t.settings.colourFilter}</label></p>
        <input type="hidden" name="roomSet" value={settings.room.set} />
        <input type="hidden" name="allWorksWalls" value={JSON.stringify(settings.allWorksWalls)} />
        <p><label>{t.settings.roomWallColour} <input name="roomWallColour" defaultValue={settings.room.wall} /></label></p>
        <fieldset>
          <legend>{t.settings.roomProps}</legend>
          {ROOM_PROPS.map((prop) => (
            <label key={prop}>
              <input type="checkbox" name="roomProps" value={prop} defaultChecked={(settings.room.props ?? ROOM_SET_PROPS[settings.room.set]).includes(prop)} /> {t.settings.roomPropNames[prop]}{" "}
            </label>
          ))}
        </fieldset>
        <p><label><input type="checkbox" name="searchVisible" defaultChecked={settings.searchVisible} /> {t.settings.searchVisible}</label></p>
        <button name="op" value="save">{t.cms.save}</button> <button name="op" value="publish">{t.cms.publish}</button>
      </form>
      <Versions documentId={document.id} kind="settings" revision={document.draft_revision} publishedVersionId={document.published_version_id} versions={loaded.versions} />
    </>
  );
});
