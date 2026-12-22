import { promises as fs } from "node:fs";
import path from "node:path";

/** Where `pnpm dev` keeps its database, and the note that says which port it is served on while it runs. */
export const devDataDir = path.join(process.cwd(), ".data", "dev-db");
const notePath = path.join(process.cwd(), ".data", "dev-db.json");

export interface DevDatabaseNote {
  pid: number;
  port: number;
}

function isRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** The running dev database, if a `pnpm dev` is serving one. */
export async function runningDevDatabase(): Promise<DevDatabaseNote | undefined> {
  try {
    const note = JSON.parse(await fs.readFile(notePath, "utf8")) as DevDatabaseNote;
    return isRunning(note.pid) ? note : undefined;
  } catch {
    return undefined;
  }
}

export async function writeDevDatabaseNote(note: DevDatabaseNote) {
  await fs.mkdir(path.dirname(notePath), { recursive: true });
  await fs.writeFile(notePath, JSON.stringify(note));
}

export async function removeDevDatabaseNote() {
  await fs.rm(notePath, { force: true });
}

export function devDatabaseUrl(port: number) {
  return `postgresql://postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
}
