import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { startsLater } from "@/lib/guide/schedule";
import { handler, HttpError, logEvent, requireRole } from "@/lib/server-utils";

const input = z.object({ kind: z.enum(["guide", "prompt"]), targetId: z.string().min(1), action: z.enum(["approve", "reject"]), note: z.string().trim().min(10, "Write a short approval note.").max(1000) });
export const POST = handler(async (req: Request) => {
  const u = await requireRole(["compliance", "cuo"], "approve changes. Switch to Compliance or CUO");
  const b = input.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, b.error.issues[0].message);
  const { kind, targetId, action, note } = b.data;
  const done = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7304)`);
    let author: string, replaced: string | null = null, startsOn: string | null = null;
    if (kind === "guide") {
      const g = t.guideVersions, [d] = await tx.select().from(g).where(and(eq(g.version, targetId), eq(g.status, "draft")));
      if (!d) throw new HttpError(409, "This version is no longer a draft.");
      author = d.author;
      // An approved guide waits for its own effective date, so a decision never cites a guide that is not in force.
      if (action === "approve" && startsLater(d.content.effectiveDate)) startsOn = d.content.effectiveDate;
      else if (action === "approve") { const [old] = await tx.update(g).set({ status: "retired" }).where(eq(g.status, "active")).returning({ v: g.version }); replaced = old?.v ?? null; }
      await tx.update(g).set({ status: action === "reject" ? "rejected" : startsOn ? "scheduled" : "active" }).where(eq(g.version, targetId));
    } else {
      const p = t.promptVersions, [d] = await tx.select().from(p).where(and(eq(p.id, targetId), eq(p.status, "draft")));
      if (!d) throw new HttpError(409, "This version is no longer a draft.");
      author = d.author;
      if (action === "approve") { const [old] = await tx.update(p).set({ status: "retired" }).where(and(eq(p.agent, d.agent), eq(p.status, "active"))).returning({ v: p.id }); replaced = old?.v ?? null; }
      await tx.update(p).set({ status: action === "approve" ? "active" : "rejected" }).where(eq(p.id, targetId));
    }
    if (author === u.name) throw new HttpError(403, "The author of a change cannot approve it.");
    const [ev] = await tx.select({ id: t.evalRuns.id }).from(t.evalRuns).where(eq(t.evalRuns.status, "completed")).orderBy(desc(t.evalRuns.startedAt)).limit(1);
    await tx.insert(t.changeApprovals).values({ kind, targetId, action: action === "approve" ? "approved" : "rejected", approver: u.name, role: u.role, note, replaced, evalRunId: ev?.id });
    await logEvent({ actor: u.name, role: u.role, action: `change.${action === "approve" ? "approved" : "rejected"}`, detail: { kind, targetId, replaced, startsOn, note, latestEvalRun: ev?.id ?? null } }, tx);
    return { replaced, startsOn };
  });
  return Response.json({ data: done });
});
