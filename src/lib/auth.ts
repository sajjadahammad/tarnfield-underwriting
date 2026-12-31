import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { MIN_PASSWORD } from "@/lib/credentials";
import { demoMode, demoSignIn, registrationProblem } from "@/lib/demo";

const logAuth = async (userId: string, action: string) => {
  const [u] = await db.select().from(t.users).where(eq(t.users.id, userId));
  if (u) await db.insert(t.auditEvents).values({ actor: u.name, role: u.role, action, detail: { userId } });
};
const HOURS = 60 * 60;

function build() {
  // Better Auth also reads this setting itself, so a missing https:// is added where both will see it.
  const url = process.env.BETTER_AUTH_URL?.trim();
  if (url && !/^https?:\/\//.test(url)) process.env.BETTER_AUTH_URL = `https://${url}`;
  const onVercel = !!process.env.VERCEL;
  const hosts = onVercel ? [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].filter((h): h is string => !!h) : ["localhost:*", "127.0.0.1:*"];
  if (process.env.NODE_ENV === "production" && (process.env.BETTER_AUTH_SECRET ?? "").length < 32) throw new Error("Set BETTER_AUTH_SECRET to at least 32 random characters. Create one with `openssl rand -base64 32`.");
  return betterAuth({
    appName: "Tarnfield Underwriting",
    baseURL: process.env.BETTER_AUTH_URL || { allowedHosts: hosts },
    database: drizzleAdapter(db, { provider: "pg", schema: { user: t.users, session: t.sessions, account: t.accounts, verification: t.verifications, rateLimit: t.rateLimits } }),
    // Accounts are issued by an administrator. Only a demo site lets people register, always as an assistant, who cannot decide a file.
    emailAndPassword: { enabled: true, disableSignUp: !demoMode(), minPasswordLength: MIN_PASSWORD },
    user: { additionalFields: { role: { type: "string", required: false, defaultValue: "assistant", input: false }, active: { type: "boolean", required: false, defaultValue: true, input: false } } },
    // A working day, with no extension and no cookie cache, so ending a session takes effect at once.
    session: { expiresIn: 12 * HOURS, disableSessionRefresh: true },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 20 }, "/sign-in/demo": { window: 60, max: 30 }, "/sign-up/email": { window: 60, max: 5 }, "/change-password": { window: 60, max: 5 }, "/get-session": false } },
    // Vercel sets these headers itself, so a visitor cannot forge them there.
    advanced: { cookiePrefix: "tarnfield", trustedProxyHeaders: onVercel },
    plugins: demoMode() ? [demoSignIn()] : [],
    databaseHooks: {
      user: {
        create: {
          before: async (u) => {
            const name = u.name.trim().replace(/\s+/g, " "), people = await db.select({ name: t.users.name }).from(t.users);
            const problem = registrationProblem(name, u.email, people.map((p) => p.name));
            if (problem) throw new APIError("UNPROCESSABLE_ENTITY", { message: problem });
            return { data: { ...u, name, role: "assistant" } };
          },
          after: async (u) => logAuth(u.id, "auth.registered"),
        },
      },
      session: {
        create: {
          before: async (s) => {
            const [u] = await db.select({ active: t.users.active }).from(t.users).where(eq(t.users.id, s.userId));
            if (!u?.active) throw new APIError("FORBIDDEN", { message: "This account is disabled. Ask your administrator." });
          },
          after: async (s) => logAuth(s.userId, "auth.signed_in"),
        },
        delete: { after: async (s) => logAuth(s.userId, "auth.session_ended") },
      },
    },
  } satisfies BetterAuthOptions);
}
let instance: ReturnType<typeof build> | undefined;
/** Built on first use, so `next build` needs neither a database nor a secret. */
export const auth = () => (instance ??= build());
