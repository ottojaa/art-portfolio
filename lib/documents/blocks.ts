import { blockDefinition } from "@/blocks";
import type { BlockDefinition } from "@/blocks/define";
import type { StoredBlock } from "./content";

export type ResolvedBlock =
  | { ok: true; block: StoredBlock; definition: BlockDefinition; props: unknown }
  | { ok: false; block: StoredBlock; reason: "unknown-type" | "invalid" | "newer-version" };

/** A stored block checked against its type: upgraded if it is older, its props parsed with defaults. */
export function resolveBlock(block: StoredBlock): ResolvedBlock {
  const definition = blockDefinition(block.type);
  if (!definition) return { ok: false, block, reason: "unknown-type" };
  if (block.v > definition.version) return { ok: false, block, reason: "newer-version" };
  let props = block.props;
  try {
    if (block.v < definition.version && definition.upgrade) props = definition.upgrade(props, block.v);
  } catch {
    return { ok: false, block, reason: "invalid" };
  }
  const parsed = definition.schema.safeParse(props ?? {});
  return parsed.success ? { ok: true, block, definition, props: parsed.data } : { ok: false, block, reason: "invalid" };
}

export function newBlock(type: string): StoredBlock | undefined {
  const definition = blockDefinition(type);
  if (!definition) return undefined;
  return { id: crypto.randomUUID(), type, v: definition.version, props: definition.schema.parse({}) };
}
