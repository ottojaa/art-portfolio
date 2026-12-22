import { Fragment, type ReactNode } from "react";
import type { StoredBlock } from "@/lib/documents/content";
import { resolveBlock } from "@/lib/documents/blocks";
import type { SiteData } from "./types";

/**
 * Draws a page's blocks from their stored (or unsaved) props. A block that doesn't fit its schema, or whose renderer
 * fails, is left out (and logged) so that one bad block never takes the page down.
 */
export function renderBlocks(blocks: StoredBlock[], site: SiteData): ReactNode[] {
  const rendered: ReactNode[] = [];
  let bandIndex = 0;
  for (const block of blocks) {
    const resolved = resolveBlock(block);
    if (!resolved.ok) {
      console.warn(`Block ${block.id} (${block.type}) left out: ${resolved.reason}`);
      continue;
    }
    try {
      const { Render, banded } = resolved.definition;
      const node = Render({ props: resolved.props, site, place: { bandIndex, key: block.id, first: rendered.length === 0 } });
      if (node === null || node === undefined) continue;
      if (banded) bandIndex++;
      rendered.push(<Fragment key={block.id}>{node}</Fragment>);
    } catch (error) {
      console.error(`Block ${block.id} (${block.type}) failed to render`, error);
    }
  }
  return rendered;
}

/** A whole page's blocks: the public pages use it, and the CMS can draw an unsaved page with it. */
export function PageBlocks({ blocks, site }: { blocks: StoredBlock[]; site: SiteData }) {
  return <>{renderBlocks(blocks, site)}</>;
}
