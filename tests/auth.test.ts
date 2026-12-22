import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { findSession, setPassword, SESSION_DAYS } from "@/lib/auth/sessions";
import { signIn } from "@/lib/auth/sign-in";
import { makeUser, runScript, servedTestDatabase, setupTestEnvironment } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;
let env: Awaited<ReturnType<typeof setupTestEnvironment>>;
beforeEach(async () => {
  env = await setupTestEnvironment();
});
afterEach(async () => {
  await env.teardown();
});

const attempt = (over: Partial<Parameters<typeof signIn>[1]> = {}) => ({
  username: "taiteilija",
  password: "oikea-salasana-123",
  ip: "10.0.0.1",
  deviceToken: undefined,
  userAgent: "test",
  ...over
});

describe("passwords", () => {
  it("hashes with scrypt and verifies only the right password", async () => {
    const hash = await hashPassword("pitkä salasana ääkkösillä");
    expect(hash).toMatch(/^scrypt\$/);
    expect(await verifyPassword("pitkä salasana ääkkösillä", hash)).toBe(true);
    expect(await verifyPassword("pitka salasana aakkosilla", hash)).toBe(false);
  });
});

describe("sessions", () => {
  it("signs in, and the session lasts a year, renewed by use", async () => {
    await makeUser(env.db);
    const now = new Date("2027-01-01T12:00:00Z");
    const result = await signIn(env.db, attempt(), now);
    if (!result.ok) throw new Error("sign-in failed");
    const row = await env.db.selectFrom("sessions").selectAll().executeTakeFirstOrThrow();
    expect(row.expires_at.getTime() - Date.now()).toBeGreaterThan((SESSION_DAYS - 1) * DAY);
    expect(row.token_hash).not.toContain(result.sessionToken);

    const later = new Date(Date.now() + 200 * DAY);
    expect(await findSession(env.db, result.sessionToken, later)).toMatchObject({ username: "taiteilija" });
    const renewed = await env.db.selectFrom("sessions").selectAll().executeTakeFirstOrThrow();
    expect(renewed.expires_at.getTime()).toBe(later.getTime() + SESSION_DAYS * DAY);
    // Unused for over a year: over.
    expect(await findSession(env.db, result.sessionToken, new Date(later.getTime() + 366 * DAY))).toBeNull();
    expect(await findSession(env.db, "not-a-token")).toBeNull();
    expect(await findSession(env.db, undefined)).toBeNull();
  });

  it("can be ended on the server", async () => {
    await makeUser(env.db);
    const result = await signIn(env.db, attempt());
    if (!result.ok) throw new Error("sign-in failed");
    await env.db.deleteFrom("sessions").execute();
    expect(await findSession(env.db, result.sessionToken)).toBeNull();
  });

  it("a password change ends the other sessions and keeps the one that made it", async () => {
    const user = await makeUser(env.db);
    const a = await signIn(env.db, attempt({ ip: "10.0.0.1" }));
    const b = await signIn(env.db, attempt({ ip: "10.0.0.2" }));
    if (!a.ok || !b.ok) throw new Error("sign-in failed");
    const sessionA = (await findSession(env.db, a.sessionToken))!;
    await setPassword(env.db, user.id, "uusi-salasana-456", sessionA.sessionId);
    expect(await findSession(env.db, a.sessionToken)).not.toBeNull();
    expect(await findSession(env.db, b.sessionToken)).toBeNull();
    expect((await signIn(env.db, attempt({ ip: "10.0.0.3" }))).ok).toBe(false);
    expect((await signIn(env.db, attempt({ ip: "10.0.0.3", password: "uusi-salasana-456" }))).ok).toBe(true);
  });
});

describe("wrong passwords", () => {
  it("are slowed down, doubling after five", async () => {
    await makeUser(env.db);
    const start = Date.now();
    for (let i = 0; i < 5; i++) {
      expect(await signIn(env.db, attempt({ password: "väärä" }), new Date(start + i))).toEqual({ ok: false, reason: "wrong" });
    }
    const blocked = await signIn(env.db, attempt(), new Date(start + 10));
    expect(blocked).toMatchObject({ ok: false, reason: "wait" });
    // After the wait, the right password works again.
    expect((await signIn(env.db, attempt(), new Date(start + 2000))).ok).toBe(true);
  });

  it("from a stranger never lock her out of a device she has signed in on", async () => {
    await makeUser(env.db);
    const first = await signIn(env.db, attempt({ ip: "10.0.0.9" }));
    if (!first.ok) throw new Error("sign-in failed");
    const now = Date.now();
    // A stranger hammers her name from many addresses.
    for (let i = 0; i < 60; i++) {
      await signIn(env.db, attempt({ ip: `192.0.2.${i % 3}`, password: "arvaus" + i }), new Date(now + i));
    }
    expect(await signIn(env.db, attempt({ ip: "192.0.2.1" }), new Date(now + 100))).toMatchObject({ reason: "wait" });
    // Her own device, even from the stranger's address, signs in at once.
    const own = await signIn(env.db, attempt({ ip: "192.0.2.1", deviceToken: first.deviceToken }), new Date(now + 100));
    expect(own.ok).toBe(true);
  });

  it("answer the same for an unknown name as for a wrong password", async () => {
    expect(await signIn(env.db, attempt({ username: "ketään-ei-ole" }))).toEqual({ ok: false, reason: "wrong" });
  });
});

describe("accounts from the command line", () => {
  it("are created with a password typed at the prompt, and reset the same way, ending all sessions", async () => {
    const served = await servedTestDatabase();
    try {
      const environment = { DATABASE_URL: served.url };
      const created = await runScript("user.ts", ["create"], environment, "Taiteilija\nhyvin-salainen-1\nhyvin-salainen-1\n");
      expect(created.output).toContain('Created "Taiteilija"');
      expect(created.code).toBe(0);
      const user = await served.db.selectFrom("users").selectAll().executeTakeFirstOrThrow();
      expect(await verifyPassword("hyvin-salainen-1", user.password_hash)).toBe(true);
      expect(created.output).not.toContain("hyvin-salainen-1");

      const again = await runScript("user.ts", ["create"], environment, "taiteilija\nhyvin-salainen-1\nhyvin-salainen-1\n");
      expect(again.code).toBe(1);
      const short = await runScript("user.ts", ["create"], environment, "toinen\nlyhyt\nlyhyt\n");
      expect(short.code).toBe(1);

      const signedIn = await signIn(served.db, attempt({ username: "taiteilija", password: "hyvin-salainen-1" }));
      if (!signedIn.ok) throw new Error("sign-in failed");
      const reset = await runScript("user.ts", ["reset-password"], environment, "taiteilija\nuusi-salasana-99\nuusi-salasana-99\n");
      expect(reset.code).toBe(0);
      expect(await findSession(served.db, signedIn.sessionToken)).toBeNull();
      const updated = await served.db.selectFrom("users").selectAll().executeTakeFirstOrThrow();
      expect(await verifyPassword("uusi-salasana-99", updated.password_hash)).toBe(true);
    } finally {
      await served.close();
    }
  });
});
