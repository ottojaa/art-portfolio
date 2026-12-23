import { Fragment, type ReactNode } from "react";
import type { StoredBlock } from "@/lib/documents/content";
import { resolveBlock } from "@/lib/documents/blocks";
import type { SiteData } from "./types";

/** One block as drawn, with the id of the stored block it came from. */
export interface RenderedBlock {
  id: string;
  node: ReactNode;
}

/**
 * Draws a page's blocks from their stored (or unsaved) props. A hidden block, one that doesn't fit its schema, or one
 * whose renderer fails, is left out (the last two logged) so that one bad block never takes the page down.
 */
export function renderBlockList(blocks: StoredBlock[], site: SiteData): RenderedBlock[] {
  const rendered: RenderedBlock[] = [];
  let bandIndex = 0;
  const above = new Set<string>(), inHero = new Set<string>();
  for (const block of blocks) {
    if (block.hidden) continue;
    const resolved = resolveBlock(block);
    if (!resolved.ok) {
      console.warn(`Block ${block.id} (${block.type}) left out: ${resolved.reason}`);
      continue;
    }
    try {
      const { Render, shows, banded } = resolved.definition;
      const input = { props: resolved.props, site, place: { bandIndex, key: block.id, first: rendered.length === 0, above, inHero } };
      const node = Render(input);
      if (node === null || node === undefined) continue;
      for (const { id } of shows?.(input) ?? []) {
        above.add(id);
        if (block.type === "hero") inHero.add(id);
      }
      if (banded) bandIndex++;
      rendered.push({ id: block.id, node });
    } catch (error) {
      console.error(`Block ${block.id} (${block.type}) failed to render`, error);
    }
  }
  return rendered;
}

export function renderBlocks(blocks: StoredBlock[], site: SiteData): ReactNode[] {
  return renderBlockList(blocks, site).map(({ id, node }) => <Fragment key={id}>{node}</Fragment>);
}

/** A whole page's blocks: the public pages use it, and the CMS can draw an unsaved page with it. */
export function PageBlocks({ blocks, site }: { blocks: StoredBlock[]; site: SiteData }) {
  return <>{renderBlocks(blocks, site)}</>;
}
