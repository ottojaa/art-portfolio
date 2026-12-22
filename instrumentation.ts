// Runs once when the server starts: brings the database's tables up to date before the first request.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL) return;
  const { db } = await import("@/lib/db");
  const { migrate } = await import("@/lib/db/migrate");
  const { ensureCoreDocuments } = await import("@/lib/documents/repo");
  const applied = await migrate(db());
  if (applied.length) console.log(`Applied migrations: ${applied.join(", ")}`);
  await ensureCoreDocuments(db());
}
