import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { PERSONA } from "@/lib/samples/definitions";
import { ROLES, type Role } from "@/lib/types";

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }

/** Wraps a route handler so that known problems become clean JSON errors. */
export function handler<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try { return await fn(...a); } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong on the server. Try again." }, { status: 500 });
    }
  };
}
export const ROLE_COOKIE = "tarnfield_role";
export async function currentRole(): Promise<Role> {
  const v = (await cookies()).get(ROLE_COOKIE)?.value as Role | undefined;
  return v && ROLES.includes(v) ? v : "assistant";
}
export async function currentUser(): Promise<{ id: string; name: string; role: Role }> {
  const role = await currentRole();
  const [u] = await db.select().from(t.users).where(eq(t.users.id, PERSONA[role]));
  if (!u) throw new HttpError(503, "The database has no users yet. Run `npm run db:setup`.");
  return { id: u.id, name: u.name, role: u.role };
}
export async function requireRole(allowed: Role[], action: string) {
  const u = await currentUser();
  if (!allowed.includes(u.role)) throw new HttpError(403, `Your current role cannot ${action}.`);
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
