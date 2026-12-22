// `pnpm user:create` and `pnpm user:reset-password`: the only way accounts come to exist or get a new password.
// The password is typed at a prompt, never given as an argument (it would end up in the shell's history).
import { sql } from "kysely";
import { MIN_PASSWORD_LENGTH, hashPassword, passwordProblem } from "../lib/auth/password";
import { setPassword } from "../lib/auth/sessions";
import { openScriptDatabase } from "./database";
import { ask } from "./prompt";

async function askPassword(): Promise<string> {
  for (;;) {
    const password = await ask("Password: ", true);
    if (passwordProblem(password)) {
      console.log(`The password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      if (!process.stdin.isTTY) throw new Error("Password too short.");
      continue;
    }
    if ((await ask("Password again: ", true)) === password) return password;
    console.log("The passwords didn't match.");
    if (!process.stdin.isTTY) throw new Error("Passwords didn't match.");
  }
}

async function main() {
  const command = process.argv[2];
  if (command !== "create" && command !== "reset-password") {
    throw new Error("Usage: tsx scripts/user.ts create | reset-password");
  }
  const { db, where, close } = await openScriptDatabase();
  try {
    console.log(`Using ${where}.`);
    const username = (await ask("Username: ")).trim();
    if (!username) throw new Error("A username is required.");
    const existing = await db
      .selectFrom("users")
      .select("id")
      .where(sql<boolean>`lower(username) = ${username.toLowerCase()}`)
      .executeTakeFirst();

    if (command === "create") {
      if (existing) throw new Error(`The user "${username}" already exists. Use pnpm user:reset-password.`);
      const password = await askPassword();
      await db.insertInto("users").values({ username, password_hash: await hashPassword(password) }).execute();
      console.log(`Created "${username}". Sign in at /hallinta.`);
    } else {
      if (!existing) throw new Error(`No user "${username}".`);
      await setPassword(db, existing.id, await askPassword());
      console.log(`New password set for "${username}". All of their sessions were ended.`);
    }
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
