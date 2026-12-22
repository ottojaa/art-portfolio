// `pnpm dev`: the Next dev server, and, when DATABASE_URL isn't set, a local Postgres for it.
// The local database is PGlite on disk in .data/dev-db, served on a localhost port so that `pnpm user:create`
// and `pnpm seed:demo` can use it while the dev server runs (PGlite allows only one process per folder).
import { spawn } from "node:child_process";
import net from "node:net";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import {
  devDataDir,
  devDatabaseUrl,
  removeDevDatabaseNote,
  runningDevDatabase,
  writeDevDatabaseNote
} from "../lib/db/dev-database";
import { openPglite } from "../lib/db/pglite";

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

async function main() {
  const env = { ...process.env };
  let shutdown = async () => {};

  if (!env.DATABASE_URL) {
    const running = await runningDevDatabase();
    if (running) {
      throw new Error(`Another \`pnpm dev\` (process ${running.pid}) is using the dev database. Stop it first.`);
    }
    const { pglite, db } = await openPglite(devDataDir);
    const port = Number(process.env.DEV_DB_PORT) || (await freePort());
    const server = new PGLiteSocketServer({ db: pglite, port, host: "127.0.0.1", maxConnections: 32 });
    await server.start();
    await writeDevDatabaseNote({ pid: process.pid, port });
    env.DATABASE_URL = devDatabaseUrl(port);
    console.log(`Dev database: PGlite in .data/dev-db, served on 127.0.0.1:${port}`);
    shutdown = async () => {
      await removeDevDatabaseNote();
      await server.stop();
      await db.destroy();
    };
  }

  const next = spawn("next", ["dev", ...process.argv.slice(2)], { env, stdio: "inherit" });
  let stopping = false;
  const stop = async (code: number) => {
    if (stopping) return;
    stopping = true;
    if (next.exitCode === null) next.kill("SIGTERM");
    await shutdown();
    process.exit(code);
  };
  next.on("exit", (code) => void stop(code ?? 0));
  process.on("SIGINT", () => void stop(0));
  process.on("SIGTERM", () => void stop(0));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
