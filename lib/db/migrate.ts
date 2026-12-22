import { promises as fs } from "node:fs";
import path from "node:path";
import { sql } from "kysely";
import type { Db } from "./index";

export const migrationsDir = path.join(process.cwd(), "migrations");

/** Applies the SQL files in `migrations/` that haven't run yet, in name order, all in one transaction. */
export async function migrate(db: Db, dir = migrationsDir): Promise<string[]> {
  const files = (await fs.readdir(/* turbopackIgnore: true */ dir)).filter((file) => file.endsWith(".sql")).sort();
  return db.transaction().execute(async (trx) => {
    // One migrator at a time, even with several app containers starting together.
    await sql`select pg_advisory_xact_lock(7243911)`.execute(trx);
    await sql`create table if not exists schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`.execute(trx);
    const done = new Set((await trx.selectFrom("schema_migrations").select("name").execute()).map((row) => row.name));
    const applied: string[] = [];
    for (const file of files) {
      if (done.has(file)) continue;
      for (const statement of splitStatements(await fs.readFile(path.join(/* turbopackIgnore: true */ dir, file), "utf8"))) {
        await sql.raw(statement).execute(trx);
      }
      await trx.insertInto("schema_migrations").values({ name: file }).execute();
      applied.push(file);
    }
    return applied;
  });
}

/**
 * Splits a SQL file into statements at top-level semicolons, skipping comments, quoted text and $$ bodies.
 * PGlite runs queries as prepared statements, which take one statement each.
 */
export function splitStatements(source: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const dollar = /^\$[A-Za-z_]*\$/.exec(rest);
    if (rest.startsWith("--")) {
      const end = source.indexOf("\n", i);
      i = end === -1 ? source.length : end + 1;
      current += "\n";
    } else if (rest.startsWith("/*")) {
      const end = source.indexOf("*/", i + 2);
      i = end === -1 ? source.length : end + 2;
    } else if (rest[0] === "'" || rest[0] === '"') {
      const quote = rest[0];
      let j = i + 1;
      while (j < source.length && !(source[j] === quote && source[j + 1] !== quote)) j += source[j] === quote ? 2 : 1;
      current += source.slice(i, j + 1);
      i = j + 1;
    } else if (dollar) {
      const end = source.indexOf(dollar[0], i + dollar[0].length);
      const stop = end === -1 ? source.length : end + dollar[0].length;
      current += source.slice(i, stop);
      i = stop;
    } else if (rest[0] === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      i += 1;
    } else {
      current += rest[0];
      i += 1;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}
