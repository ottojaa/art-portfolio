import type { ReactNode } from "react";
import type { z } from "zod";
import type { PublicArtworkCard, SiteData } from "@/lib/public/types";

/** Where a block sits on its page. */
export interface BlockPlace {
  /** Its place among the page's banded blocks (Graafinen's automatic bands take five colours in turn). */
  bandIndex: number;
  /** Its stable key on the page (the stored block's id). */
  key: string;
  /** The first block on the page, under the site's header. */
  first: boolean;
  /** The works the page already shows above this block, by id. */
  above: ReadonlySet<string>;
  /** Those of them that a hero shows. */
  inHero: ReadonlySet<string>;
}

/** A field of the plain block form the CMS shows until the real editor comes. */
export interface BlockField {
  name: string;
  label: string;
  kind: "text" | "textarea" | "number";
}

export interface BlockDefinition<Schema extends z.ZodType = z.ZodType> {
  /** Stored in the page; never change it once pages use it. */
  type: string;
  /** Raise it when the props' shape changes, and teach `upgrade` the old shape. */
  version: number;
  label: string;
  /** Every field has a default, so `schema.parse({})` is a new block. */
  schema: Schema;
  /** Turns props stored at an older version into the current shape. */
  upgrade?: (props: unknown, fromVersion: number) => unknown;
  fields: BlockField[];
  /** Whether the block takes a band in Graafinen (its heading sits on a colour band). */
  banded?: boolean;
  /** The works the block will show, so that the blocks below it needn't repeat them. */
  shows?: (props: { props: z.output<Schema>; site: SiteData; place: BlockPlace }) => PublicArtworkCard[];
  /**
   * Draws the block from its props and the site's published works and settings, or nothing when it has none to show. Synchronous and free of database
   * code, so a block renders from unsaved props on the server or in the browser alike (the CMS edits pages live).
   */
  Render: (props: { props: z.output<Schema>; site: SiteData; place: BlockPlace }) => ReactNode;
}

export function defineBlock<Schema extends z.ZodType>(definition: BlockDefinition<Schema>): BlockDefinition<Schema> {
  return definition;
}
