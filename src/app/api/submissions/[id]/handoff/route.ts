import { and, eq } from "drizzle-orm";
import { db, t } from "@/db";
import { getSubmission, handler, HttpError, logEvent, requireRole } from "@/lib/server-utils";

export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireRole(["assistant"], "confirm values. Switch to Assistant");
  const s = await getSubmission((await params).id);
  const [done] = await db.update(t.submissions).set({ status: "ready", readyAt: new Date() }).where(and(eq(t.submissions.id, s.id), eq(t.submissions.status, "assistant_review"))).returning({ id: t.submissions.id });
  if (!done) throw new HttpError(409, "This file is not waiting for an assistant check.");
  await logEvent({ submissionId: s.id, actor: u.name, role: u.role, action: "assistant.confirmed", detail: { flags: s.completeness?.reviewFlags ?? [] } });
  return Response.json({ data: { status: "ready" } });
});
