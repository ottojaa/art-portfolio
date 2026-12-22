import type { ReactNode } from "react";
import type { BlockContext } from "@/blocks/define";
import type { StoredBlock } from "@/lib/documents/content";
import { resolveBlock } from "@/lib/documents/blocks";

/**
 * Renders a page's blocks. A block that doesn't fit its schema, or whose renderer fails, is left out (and logged)
 * so that one bad block never takes the page down.
 */
export async function renderBlocks(blocks: StoredBlock[], context: BlockContext): Promise<ReactNode[]> {
  const rendered: ReactNode[] = [];
  for (const block of blocks) {
    const resolved = resolveBlock(block);
    if (!resolved.ok) {
      console.warn(`Block ${block.id} (${block.type}) left out: ${resolved.reason}`);
      continue;
    }
    try {
      const { Render } = resolved.definition;
      rendered.push(<div key={block.id} data-block={block.type}>{await Render({ props: resolved.props, context })}</div>);
    } catch (error) {
      console.error(`Block ${block.id} (${block.type}) failed to render`, error);
    }
  }
  return rendered;
}
