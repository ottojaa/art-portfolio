import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Kysely, sql } from "kysely";
import type { Database } from "../lib/db/types";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(dirname, "..", "migrations");
let db: Kysely<Database> | undefined;

async function loadEnvFile(file: string) {
  try {
    const body = await fs.readFile(file, "utf8");
    for (const line of body.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;

      const separator = trimmed.indexOf("=");
      if (separator === -1) continue;

      const key = trimmed.slice(0, separator).trim();
      const rawValue = trimmed.slice(separator + 1).trim();
      const value = rawValue.replace(/^['"]|['"]$/g, "");

      process.env[key] ??= value;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

async function main() {
  await loadEnvFile(path.join(process.cwd(), ".env"));
  await loadEnvFile(path.join(process.cwd(), ".env.local"));

  const imported = await import("../lib/db");
  db = imported.db;

  await db.schema
    .createTable("kysely_migration")
    .ifNotExists()
    .addColumn("name", "text", (col) => col.primaryKey())
    .addColumn("executed_at", "timestamptz", (col) => col.notNull().defaultTo(sql`now()`))
    .execute();

  const completed = await db.selectFrom("kysely_migration").select("name").execute();
  const completedNames = new Set(completed.map((migration) => migration.name));
  const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();

  for (const file of files) {
    if (completedNames.has(file)) continue;

    const body = await fs.readFile(path.join(migrationsDir, file), "utf8");
    await db.transaction().execute(async (trx) => {
      await sql.raw(body).execute(trx);
      await trx.insertInto("kysely_migration").values({ name: file }).execute();
    });

    console.log(`Applied ${file}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db?.destroy();
  });
