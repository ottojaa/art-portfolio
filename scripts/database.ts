// How the command-line scripts reach the database: DATABASE_URL if set, else the running `pnpm dev`'s database,
// else the dev database folder opened directly.
import { connectPostgres, installDb, type Db } from "../lib/db";
import { devDataDir, devDatabaseUrl, runningDevDatabase } from "../lib/db/dev-database";
import { migrate } from "../lib/db/migrate";
import { openPglite } from "../lib/db/pglite";

export async function openScriptDatabase(): Promise<{ db: Db; where: string; close: () => Promise<void> }> {
  let db: Db;
  let where: string;
  const url = process.env.DATABASE_URL;
  const running = url ? undefined : await runningDevDatabase();
  if (url) {
    db = connectPostgres(url, 2);
    where = "DATABASE_URL";
  } else if (running) {
    db = connectPostgres(devDatabaseUrl(running.port), 2);
    where = "the running dev server's database";
  } else {
    db = (await openPglite(devDataDir)).db;
    where = "the dev database in .data/dev-db";
  }
  await migrate(db);
  installDb(db);
  return { db, where, close: () => db.destroy() };
}
