import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { getSubmission, handler, HttpError, logEvent, requireRole } from "@/lib/server-utils";

const input = z.object({ emailId: z.uuid(), subject: z.string().trim().min(3).max(300), body: z.string().trim().min(20).max(10_000) });
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireRole(["assistant"], "send broker emails. Switch to Assistant");
  const s = await getSubmission((await params).id);
  const b = input.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, z.prettifyError(b.error));
  // The reference is what matches the reply, so it cannot be edited away.
  const subject = b.data.subject.includes(s.ref) ? b.data.subject : `${b.data.subject} [${s.ref}]`;
  await db.transaction(async (tx) => {
    const [m] = await tx.update(t.emails).set({ status: "sent", subject, body: b.data.body, approvedBy: u.name, sentAt: new Date(), messageId: `<${crypto.randomUUID()}@tarnfield.example>` })
      .where(and(eq(t.emails.id, b.data.emailId), eq(t.emails.submissionId, s.id), eq(t.emails.status, "pending_approval"))).returning();
    if (!m) throw new HttpError(409, "This draft was already sent or replaced. Refresh the page.");
    await tx.update(t.submissions).set({ status: "awaiting_broker" }).where(and(eq(t.submissions.id, s.id), eq(t.submissions.status, "incomplete")));
    await logEvent({ submissionId: s.id, actor: u.name, role: u.role, action: "broker_email.approved_and_sent", detail: { emailId: m.id, to: m.toAddress, subject, body: m.body, agentDraft: m.draftBody, edited: m.body !== m.draftBody, delivery: "stand-in outbox" } }, tx);
  });
  return Response.json({ data: { sent: true } });
});
