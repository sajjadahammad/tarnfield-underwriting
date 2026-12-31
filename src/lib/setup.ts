import { db, t } from "@/db";

/** What stops this deployment from working, in words an administrator can act on. Names settings, never their values. */
export async function setupProblem(): Promise<string | null> {
  if (process.env.NODE_ENV === "production" && (process.env.BETTER_AUTH_SECRET ?? "").length < 32) return "BETTER_AUTH_SECRET is missing or shorter than 32 characters.";
  if (!process.env.DATABASE_URL) return "DATABASE_URL is not set.";
  try {
    const [u] = await db.select({ id: t.users.id }).from(t.users).limit(1);
    return u ? null : "The database has no accounts yet. Run npm run db:seed.";
  } catch (e) {
    console.error(e);
    const code = ((e as { cause?: { code?: string } }).cause ?? (e as { code?: string })).code;
    return code === "42P01" || code === "42703" ? "The database is not set up yet. Run npm run db:migrate and npm run db:seed." : "The database did not answer. Check DATABASE_URL.";
  }
}
