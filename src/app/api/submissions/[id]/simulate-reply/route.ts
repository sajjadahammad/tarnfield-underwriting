import { and, desc, eq } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after } from "next/server";
import { z } from "zod";
import { db, t } from "@/db";
import { receiveEmail } from "@/lib/intake";
import { currentOwnKey } from "@/lib/own-key";
import { assertCapacity, executeRun, startRun } from "@/lib/pipeline";
import { sampleByKey } from "@/lib/samples/definitions";
import { getSubmission, handler, HttpError } from "@/lib/server-utils";

export const maxDuration = 300;
const input = z.object({ body: z.string().trim().max(10_000).optional() });
/** Plays the broker. The reply goes through the same intake and matching code as real mail. */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const s = await getSubmission((await params).id);
  const typed = input.safeParse(await req.json().catch(() => ({}))).data?.body;
  if (s.status !== "awaiting_broker") throw new HttpError(409, "Approve and send the broker email first.");
  const [sent] = await db.select().from(t.emails).where(and(eq(t.emails.submissionId, s.id), eq(t.emails.direction, "outbound"), eq(t.emails.status, "sent"))).orderBy(desc(t.emails.sentAt)).limit(1);
  const sample = sampleByKey(s.sampleKey), reply = typed ? undefined : sample?.reply;
  if (!typed && !reply) throw new HttpError(422, "This submission has no scripted reply. Type what the broker would say.");
  const own = await currentOwnKey();
  await assertCapacity(own);
  const attachments = reply ? [{ filename: reply.sovFile, bytes: new Uint8Array(await readFile(path.join(process.cwd(), "public", "samples", sample!.folder, reply.sovFile))) }] : [];
  const r = await receiveEmail({ from: s.brokerEmail, subject: `Re: ${sent?.subject ?? reply?.subject ?? s.ref}`, body: typed ?? reply!.body, inReplyTo: sent?.messageId, attachments });
  if (r.submissionId !== s.id) throw new HttpError(500, "The reply matched a different submission.");
  const runId = await startRun(s.id, "broker_reply", own);
  after(() => executeRun(runId, s.id, own));
  return Response.json({ data: { runId, matchedBy: r.matched } }, { status: 202 });
});
