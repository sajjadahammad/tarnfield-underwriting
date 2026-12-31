import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint, formCsrfMiddleware, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { DEMO_SIGN_INS, SEED_USERS, staffEmail } from "./samples/definitions";
import type { Role } from "./types";

export type DemoAccount = { id: string; name: string; role: Role };
/** On only when DEMO_MODE is "true". Anyone who can open the site can then use the demo accounts without a password, or register. */
export const demoMode = () => process.env.DEMO_MODE === "true";
/** The five fictional accounts, or none when the setting is off. */
export const demoAccounts = (): DemoAccount[] => (demoMode() ? SEED_USERS.filter((u) => DEMO_SIGN_INS.includes(u.id)).map(({ id, name, role }) => ({ id, name, role })) : []);

const plainName = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** Why this person cannot register, or null. Names appear in audit records, so nobody may take one that is in use. */
export function registrationProblem(name: string, email: string, taken: string[]): string | null {
  if (name.length < 2 || name.length > 60 || !/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .,'’-]*$/u.test(name)) return "Enter your name with letters, 2 to 60 characters.";
  if (/@([^@]*\.)?tarnfield\.example$/i.test(email)) return "Use your own email address. This one is kept for demo staff.";
  return taken.some((t) => plainName(t) === plainName(name)) ? "Someone here already uses that name. Add an initial or a second name." : null;
}

/** Signs in to a demo account, ending the session it replaces. No other account can be opened this way. */
export const demoSignIn = () => ({
  id: "demo-sign-in",
  endpoints: {
    demoSignIn: createAuthEndpoint("/sign-in/demo", { method: "POST", body: z.object({ id: z.string() }), use: [formCsrfMiddleware] }, async (ctx) => {
      const a = demoAccounts().find((x) => x.id === ctx.body.id);
      const user = a && (await ctx.context.internalAdapter.findUserById(a.id));
      if (!user || user.email !== staffEmail(a.name)) throw new APIError("NOT_FOUND", { message: "That demo account is not available." });
      const old = await getSessionFromCtx(ctx).catch(() => null);
      const session = await ctx.context.internalAdapter.createSession(user.id);
      await setSessionCookie(ctx, { session, user });
      if (old) await ctx.context.internalAdapter.deleteSession(old.session.token);
      return ctx.json({ ok: true });
    }),
  },
}) satisfies BetterAuthPlugin;
