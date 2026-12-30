import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { LIMITS, parseDocument, ParseError } from "./parsing/parse";
import { normalizeName } from "./policy/normalize";
import { INBOX_ADDRESS } from "./pipeline";
import { HttpError, logEvent, sha256 } from "./server-utils";

export type InboundEmail = {
  from: string; subject: string; body: string; messageId?: string; inReplyTo?: string; receivedAt?: Date; sampleKey?: string;
  attachments: { filename: string; bytes: Uint8Array }[];
};
const OPEN_FOR_REPLY = ["incomplete", "awaiting_broker", "assistant_review", "ready", "referred", "received", "failed"] as const;
export const REF = /TCI-\d{4}-\d{4,}/;
const domain = (e: string) => e.toLowerCase().split("@")[1] ?? "";

/** Reference first, then the reply header, then broker plus insured name on files that are waiting for a reply. */
async function matchSubmission(e: InboundEmail): Promise<{ id: string; how: string } | null> {
  const ref = `${e.subject}\n${e.body}`.match(REF)?.[0];
  const open = inArray(t.submissions.status, [...OPEN_FOR_REPLY]);
  if (ref) {
    const [s] = await db.select().from(t.submissions).where(and(eq(t.submissions.ref, ref), open));
    if (s && domain(s.brokerEmail) === domain(e.from)) return { id: s.id, how: `reference ${ref}` };
  }
  if (e.inReplyTo) {
    const [m] = await db.select({ id: t.submissions.id, broker: t.submissions.brokerEmail }).from(t.emails).innerJoin(t.submissions, eq(t.emails.submissionId, t.submissions.id)).where(and(eq(t.emails.messageId, e.inReplyTo), open));
    if (m && domain(m.broker) === domain(e.from)) return { id: m.id, how: "reply header" };
  }
  const text = normalizeName(`${e.subject} ${e.body}`);
  const waiting = await db.select().from(t.submissions).where(inArray(t.submissions.status, ["incomplete", "awaiting_broker"])).orderBy(desc(t.submissions.receivedAt));
  const hits = waiting.filter((s) => domain(s.brokerEmail) === domain(e.from) && normalizeName(s.insuredName).length > 3 && text.includes(normalizeName(s.insuredName)));
  return hits.length === 1 ? { id: hits[0].id, how: "broker and insured name" } : null;
}

/** Stores an email and its files. Returns the submission it belongs to. */
export async function receiveEmail(e: InboundEmail): Promise<{ submissionId: string; ref: string; matched: string | null; duplicate: boolean }> {
  if (e.attachments.length > LIMITS.files) throw new HttpError(413, `Send at most ${LIMITS.files} files.`);
  if (e.messageId) {
    const [seen] = await db.select({ id: t.submissions.id, ref: t.submissions.ref }).from(t.emails).innerJoin(t.submissions, eq(t.emails.submissionId, t.submissions.id)).where(eq(t.emails.messageId, e.messageId));
    if (seen) return { submissionId: seen.id, ref: seen.ref, matched: "already received", duplicate: true };
  }
  const parsed: (InboundEmail["attachments"][number] & Awaited<ReturnType<typeof parseDocument>>)[] = [];
  try {
    for (const a of e.attachments) parsed.push({ ...a, ...(await parseDocument(a.filename, a.bytes)) });
  } catch (err) {
    if (err instanceof ParseError) throw new HttpError(422, err.message);
    throw err;
  }
  const match = await matchSubmission(e);
  if (!match && !parsed.length) throw new HttpError(422, "This email does not match an open submission and has no PDF, XLSX or CSV attachment to read.");
  const now = e.receivedAt ?? new Date();

  return db.transaction(async (tx) => {
    let id = match?.id, ref: string;
    if (id) [{ ref }] = await tx.select({ ref: t.submissions.ref }).from(t.submissions).where(eq(t.submissions.id, id));
    else {
      // The lock keeps reference numbers unique when two emails arrive together.
      await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
      const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(substring(${t.submissions.ref} from '[0-9]+$')::int), 0) + 1` }).from(t.submissions);
      ref = `TCI-${now.getUTCFullYear()}-${String(next).padStart(4, "0")}`;
      const [s] = await tx.insert(t.submissions).values({ ref, insuredName: guessInsured(e.subject), brokerFirm: domain(e.from) || "Unknown broker", brokerEmail: e.from, receivedAt: now, sampleKey: e.sampleKey }).returning({ id: t.submissions.id });
      id = s.id;
    }
    const [mail] = await tx.insert(t.emails).values({
      submissionId: id, direction: "inbound", status: "received", messageId: e.messageId ?? `<${crypto.randomUUID()}@inbound.example>`, inReplyTo: e.inReplyTo,
      fromAddress: e.from, toAddress: INBOX_ADDRESS, subject: e.subject, body: e.body, matchedBy: match?.how, sentAt: now,
    }).returning({ id: t.emails.id });
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(t.emails).where(and(eq(t.emails.submissionId, id), eq(t.emails.direction, "inbound")));
    const bodyName = n === 1 ? "Email.txt" : `Email_reply_${n - 1}.txt`;
    const files = [...parsed, { filename: bodyName, bytes: new TextEncoder().encode(`Subject: ${e.subject}\n\n${e.body}`), mime: "text/plain", parsed: { kind: "email" as const, text: `From: ${e.from}\nSubject: ${e.subject}\n\n${e.body}` } }];
    const taken = new Set((await tx.select({ f: t.documents.filename }).from(t.documents).where(eq(t.documents.submissionId, id))).map((d) => d.f));
    for (const f of files) {
      let name = f.filename.replace(/[\\/\u0000-\u001f<>"]/g, "_").slice(-120);
      for (let i = 2; taken.has(name); i++) name = f.filename.replace(/(\.[^.]+)$/, `_${i}$1`);
      taken.add(name);
      await tx.insert(t.documents).values({ submissionId: id, emailId: mail.id, filename: name, mime: f.mime, size: f.bytes.byteLength, sha256: sha256(f.bytes), bytes: Buffer.from(f.bytes), parsed: f.parsed, createdAt: now });
    }
    await logEvent({ submissionId: id, actor: e.from, role: "broker", action: match ? "email.reply_matched" : "email.received", detail: { subject: e.subject, files: files.map((f) => f.filename), matchedBy: match?.how ?? null } }, tx);
    return { submissionId: id, ref, matched: match?.how ?? null, duplicate: false };
  });
}
/** A placeholder until the extraction agent reads the application. */
const guessInsured = (subject: string) => subject.replace(/^(re|fw|fwd|urgent|new submission)\b[\s:,-]*/gi, "").split(/\s[-–]\s|,|:\s/)[0].trim().slice(0, 120) || "New submission";
