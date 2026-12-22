import { promises as fs } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Kysely, PGliteDialect } from "kysely";
import { migrate } from "./migrate";
import type { Db } from "./index";
import type { Database } from "./schema";

/** An in-process Postgres: in memory when `dataDir` is undefined (tests), on disk otherwise (dev). */
export async function openPglite(dataDir?: string): Promise<{ pglite: PGlite; db: Db }> {
  if (dataDir) await fs.mkdir(path.dirname(dataDir), { recursive: true });
  const pglite = await PGlite.create(dataDir);
  const db = new Kysely<Database>({ dialect: new PGliteDialect({ pglite }) });
  await migrate(db);
  return { pglite, db };
}
