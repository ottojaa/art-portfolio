import { formatDateTime } from "@/lib/format";
import { t } from "@/lib/labels";
import { restoreVersionAction } from "@/app/hallinta/_actions/documents";

interface Props {
  documentId: string;
  kind: string;
  revision: number;
  publishedVersionId: string | null;
  versions: { id: string; number: number; published_at: Date }[];
}

/** Every published version, each of which can be brought back into the draft. */
export function Versions({ documentId, kind, revision, publishedVersionId, versions }: Props) {
  if (versions.length === 0) return <p>{t.cms.notPublishedYet}</p>;
  return (
    <>
      <h2>{t.cms.versions}</h2>
      <ul>
        {versions.map((version) => (
          <li key={version.id}>
            {t.cms.version(version.number, formatDateTime(version.published_at))}
            {version.id === publishedVersionId ? ` · ${t.artwork.statuses.published}` : ""}{" "}
            <form action={restoreVersionAction} style={{ display: "inline" }}>
              <input type="hidden" name="id" value={documentId} />
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="revision" value={revision} />
              <input type="hidden" name="versionId" value={version.id} />
              <button type="submit">{t.cms.restoreToDraft}</button>
            </form>
          </li>
        ))}
      </ul>
    </>
  );
}
