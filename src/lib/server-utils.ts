import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { auth } from "@/lib/auth";
import { setupProblem } from "@/lib/setup";
import type { Role } from "@/lib/types";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

type Handler<A extends unknown[]> = (req: Request, ...rest: A) => Promise<Response>;
/** Wraps a route handler: callers must be signed in, and known problems become clean JSON errors. `open` routes check the caller themselves. */
export function handler<A extends unknown[]>(fn: Handler<A>, o: { open?: boolean } = {}): Handler<A> {
  return async (req, ...rest) => {
    try {
      if (!o.open) await requireSession(req);
      return await fn(req, ...rest);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong on the server. Try again." }, { status: 500 });
    }
  };
}
export type SessionUser = { id: string; name: string; email: string; role: Role };
/** The signed-in person, or null. Read from the database each time, so a disabled account stops working at once. */
export const sessionUser = cache(async (): Promise<SessionUser | null> => {
  const s = await auth().api.getSession({ headers: await headers() });
  if (!s) return null;
  const [u] = await db.select().from(t.users).where(eq(t.users.id, s.user.id));
  return u?.active ? { id: u.id, name: u.name, email: s.user.email, role: u.role } : null;
});
export async function currentUser(): Promise<SessionUser> {
  const u = await sessionUser();
  if (!u) throw new HttpError(401, "Sign in to continue.");
  return u;
}
/** For API routes. A browser request that changes something must also come from this site. */
export async function requireSession(req: Request) {
  const origin = req.headers.get("origin");
  if (!["GET", "HEAD"].includes(req.method) && origin && (!URL.canParse(origin) || new URL(origin).host !== req.headers.get("host"))) throw new HttpError(403, "This request came from another site.");
  return currentUser();
}
/** For pages. Sends anyone who is not signed in to the sign-in page, and back afterwards. If setup is unfinished, that page says what is wrong. */
export async function pageUser(from: string): Promise<SessionUser> {
  const u = await sessionUser().catch(async (e) => { if (await setupProblem()) return null; throw e; });
  return u ?? redirect(`/login?next=${encodeURIComponent(from)}`);
}
/** Compares secrets without revealing how much of one matched. */
export const sameSecret = (a: string | null, b: string) => timingSafeEqual(Buffer.from(sha256(a ?? "")), Buffer.from(sha256(b)));
export async function requireRole(allowed: Role[], action: string) {
  const u = await currentUser();
  if (!allowed.includes(u.role)) throw new HttpError(403, `Your role cannot ${action}.`);
  return u;
}
export const isUuid = (s: string) => /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s);
export async function getSubmission(id: string) {
  const [s] = isUuid(id) ? await db.select().from(t.submissions).where(eq(t.submissions.id, id)) : [];
  if (!s) throw new HttpError(404, "Submission not found.");
  return s;
}
export const sha256 = (b: string | Uint8Array) => createHash("sha256").update(b).digest("hex");
/** Key-sorted JSON, so a hash can be recomputed after Postgres reorders jsonb keys. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
export const logEvent = (e: { submissionId?: string | null; actor: string; role: string; action: string; detail?: Record<string, unknown> }, tx: Pick<typeof db, "insert"> = db) =>
  tx.insert(t.auditEvents).values({ submissionId: e.submissionId ?? null, actor: e.actor, role: e.role, action: e.action, detail: e.detail ?? {} });
