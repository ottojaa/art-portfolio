import { fi, type Labels } from "./fi";

/** The site's labels. Finnish only for now; a second language would pick its file here. */
export const t: Labels = fi;
export type { Labels };

/** The CMS editors' labels, kept apart so the public pages never load them (lib/labels/editor-fi.ts). */
export { editorFi as te, type EditorLabels } from "./editor-fi";
