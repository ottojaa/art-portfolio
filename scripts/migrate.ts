// `pnpm db:migrate`: applies pending migrations to DATABASE_URL (or the dev database).
import { openScriptDatabase } from "./database";

const { where, close } = await openScriptDatabase();
console.log(`Migrations are up to date in ${where}.`);
await close();
