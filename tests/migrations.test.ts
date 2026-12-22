import { readdir } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { migrate, splitStatements } from "@/lib/db/migrate";
import { openPglite } from "@/lib/db/pglite";

describe("migrations", () => {
  it("split SQL at top-level semicolons only", () => {
    expect(
      splitStatements(`-- a comment; with a semicolon
        create table a (x text default 'semi;colon');
        /* block; comment */ create function f() returns int as $$ begin return 1; end; $$ language plpgsql;
        select 'it''s; fine';`)
    ).toEqual([
      "create table a (x text default 'semi;colon')",
      "create function f() returns int as $$ begin return 1; end; $$ language plpgsql",
      "select 'it''s; fine'"
    ]);
  });

  it("apply once, and again only what is new", async () => {
    const { db } = await openPglite();
    try {
      expect(await migrate(db)).toEqual([]);
      const applied = await db.selectFrom("schema_migrations").select("name").execute();
      const files = (await readdir(path.join(process.cwd(), "migrations"))).filter((f) => f.endsWith(".sql")).sort();
      expect(files[0]).toBe("001_initial.sql");
      expect(applied.map((row) => row.name)).toEqual(files);
    } finally {
      await db.destroy();
    }
  });
});
