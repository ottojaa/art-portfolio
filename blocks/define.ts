import type { ReactNode } from "react";
import type { z } from "zod";
import type { PublicArtworkCard } from "@/lib/public/types";

/** What a block may ask of the site when it renders. Passed in, so block files import no database code. */
export interface BlockContext {
  recentArtworks(count: number): Promise<PublicArtworkCard[]>;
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
  Render: (props: { props: z.output<Schema>; context: BlockContext }) => ReactNode | Promise<ReactNode>;
}

export function defineBlock<Schema extends z.ZodType>(definition: BlockDefinition<Schema>): BlockDefinition<Schema> {
  return definition;
}
