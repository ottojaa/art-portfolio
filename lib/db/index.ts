import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { Database } from "./schema";

export type Db = Kysely<Database>;

const holder = globalThis as typeof globalThis & { artPortfolioDb?: Db };

/** Opens a Kysely instance on a real Postgres (or the dev server's PGlite socket) through `pg`. */
export function connectPostgres(connectionString: string, max = 10): Db {
  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString, max }) })
  });
}

/**
 * The app's database. Production and `pnpm start` need DATABASE_URL; `pnpm dev` sets it to the in-process
 * PGlite it starts. Tests and scripts install their own instance with `installDb`.
 */
export function db(): Db {
  if (!holder.artPortfolioDb) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set. Start the dev server with `pnpm dev`, which provides a local database.");
    }
    holder.artPortfolioDb = connectPostgres(url);
  }
  return holder.artPortfolioDb;
}

export function installDb(instance: Db | undefined) {
  holder.artPortfolioDb = instance;
}
