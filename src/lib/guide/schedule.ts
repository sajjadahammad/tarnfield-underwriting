import { and, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { logEvent } from "@/lib/server-utils";

export const today = () => new Date().toISOString().slice(0, 10);
export const startsLater = (effectiveDate: string, now = today()) => effectiveDate > now;

/** Puts an approved guide into force once its effective date arrives. Called before the active guide is read. */
export async function activateDueGuides() {
  const g = t.guideVersions, due = and(eq(g.status, "scheduled"), sql`${g.content}->>'effectiveDate' <= ${today()}`);
  if (!(await db.select({ v: g.version }).from(g).where(due).limit(1)).length) return;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7304)`);
    const ready = await tx.select({ v: g.version }).from(g).where(due).orderBy(sql`${g.content}->>'effectiveDate' desc`);
    if (!ready.length) return;
    const [old] = await tx.update(g).set({ status: "retired" }).where(eq(g.status, "active")).returning({ v: g.version });
    for (const [i, r] of ready.entries()) await tx.update(g).set({ status: i ? "retired" : "active" }).where(eq(g.version, r.v));
    await logEvent({ actor: "Guide schedule", role: "system", action: "guide.in_force", detail: { version: ready[0].v, replaced: old?.v ?? null } }, tx);
  });
}
