import { Kysely, PostgresDialect } from "kysely";
import { Pool } from "pg";
import type { Database } from "./types";

const globalForDb = globalThis as typeof globalThis & {
  artPortfolioDb?: Kysely<Database>;
};

const defaultDevelopmentDatabaseUrl = "postgresql://art_user:art_password@localhost:5433/art_portfolio";
const connectionString =
  process.env.DATABASE_URL ?? (process.env.NODE_ENV === "production" ? undefined : defaultDevelopmentDatabaseUrl);

export const db =
  globalForDb.artPortfolioDb ??
  new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString,
        max: 10
      })
    })
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.artPortfolioDb = db;
}
