import { activateDueGuides } from "./guide/schedule";
import "server-only";
import { asc, avg, count, desc, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { verifyRecord } from "./decisions";
import type { ParsedDoc } from "./parsing/types";
import { latestRun } from "./pipeline";
import { sampleByKey } from "./samples/definitions";
import { isUuid } from "./server-utils";
import { CLOSED_STATUSES, type Clearance, type Completeness, type Decision, type Extraction, type Role, type Triage } from "./types";
import { daysUntil } from "./utils";

type Json<T> = T extends Date ? string : T extends (infer U)[] ? Json<U>[] : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
const plain = <T,>(v: unknown) => JSON.parse(JSON.stringify(v)) as T;

export async function listSubmissions() {
  const rows = await db.select({ s: t.submissions, underwriter: t.users.name }).from(t.submissions).leftJoin(t.users, eq(t.submissions.assignedTo, t.users.id)).orderBy(desc(t.submissions.receivedAt)).limit(500);
  const drafts = new Set((await db.select({ id: t.emails.submissionId }).from(t.emails).where(eq(t.emails.status, "pending_approval"))).map((e) => e.id));
  return rows.map(({ s, underwriter }) => ({
    id: s.id, ref: s.ref, insuredName: s.insuredName, brokerFirm: s.brokerFirm, status: s.status, policyStartDate: s.policyStartDate, days: daysUntil(s.policyStartDate), tiv: s.tiv,
    recommendation: s.triage?.recommendation ?? null, authority: s.authorityTier, clearance: s.clearance?.status ?? null, missing: s.completeness?.missing.length ?? null,
    discrepancies: s.extraction?.discrepancies.length ?? 0, pendingDraft: drafts.has(s.id) && !CLOSED_STATUSES.includes(s.status), underwriter, assignedTo: s.assignedTo, receivedAt: s.receivedAt.toISOString(), locations: s.extraction?.locations.length ?? 0,
  }));
}
export type SubmissionRow = Awaited<ReturnType<typeof listSubmissions>>[number];

type Sub = typeof t.submissions.$inferSelect;
export type RunView = Json<NonNullable<Awaited<ReturnType<typeof latestRun>>>>;
export type Detail = Json<Omit<Sub, "extraction" | "triage" | "clearance" | "completeness">> & Pick<Sub, "extraction" | "triage" | "clearance" | "completeness"> & {
  days: number | null; underwriter: string | null; hasScriptedReply: boolean; emails: Json<typeof t.emails.$inferSelect>[];
  documents: { id: string; emailId: string | null; filename: string; mime: string; size: number; sha256: string; parsed: ParsedDoc }[];
  run: RunView | null; decisions: { id: string; decision: Decision; decidedBy: string; decidedRole: Role; rationale: string; isOverride: boolean; createdAt: string }[];
};
export async function submissionDetail(id: string): Promise<Detail | null> {
  if (!isUuid(id)) return null;
  const [row] = await db.select({ s: t.submissions, underwriter: t.users.name }).from(t.submissions).leftJoin(t.users, eq(t.submissions.assignedTo, t.users.id)).where(eq(t.submissions.id, id));
  if (!row) return null;
  const d = t.documents, a = t.auditRecords;
  const emails = await db.select().from(t.emails).where(eq(t.emails.submissionId, id)).orderBy(asc(t.emails.sentAt));
  const docs = await db.select({ id: d.id, emailId: d.emailId, filename: d.filename, mime: d.mime, size: d.size, sha256: d.sha256, parsed: d.parsed }).from(d).where(eq(d.submissionId, id)).orderBy(asc(d.createdAt), asc(d.filename));
  const run = await latestRun(id);
  const decisions = await db.select({ id: a.id, decision: a.decision, decidedBy: a.decidedBy, decidedRole: a.decidedRole, rationale: a.rationale, isOverride: a.isOverride, createdAt: a.createdAt }).from(a).where(eq(a.submissionId, id)).orderBy(desc(a.seq));
  // The browser renders the real PDF, so its extracted text stays on the server.
  const documents = docs.map((x) => ({ ...x, parsed: x.parsed.kind === "pdf" ? { kind: "pdf", pages: x.parsed.pages.map((p) => ({ page: p.page, text: "" })) } : x.parsed }));
  return plain({ ...row.s, days: daysUntil(row.s.policyStartDate), underwriter: row.underwriter, hasScriptedReply: !!sampleByKey(row.s.sampleKey)?.reply, emails, documents, run, decisions });
}

export async function prepTime() {
  const secs = sql<number>`extract(epoch from ${t.agentRuns.finishedAt} - ${t.agentRuns.startedAt})`;
  const [r] = await db.select({ avg: avg(secs), n: count() }).from(t.agentRuns).where(sql`${t.agentRuns.status} = 'completed' and ${t.agentRuns.submissionId} is not null`);
  return { seconds: r?.avg == null ? null : Number(r.avg), runs: r?.n ?? 0 };
}

export type Snapshot = {
  capturedAt: string; submission: { ref: string; insuredName: string; brokerFirm: string; policyStartDate: string | null; tiv: number | null; receivedAt: string; readyAt: string | null; policySystemId: string | null; assignedTo: string | null };
  documents: { id: string; filename: string; sha256: string; size: number }[]; emails: { id: string; direction: string; status: string; subject: string; body: string; approvedBy: string | null; sentAt: string }[];
  extraction: Extraction; clearance: Clearance | null; completeness: Completeness; recommendation: Triage;
  guide: { version: string; effectiveDate: string; citedSections: { id: string; title: string; page: number; body: string[] }[] };
  agentRun: (Pick<RunView, "id" | "trigger" | "startedAt" | "finishedAt"> & { steps: Pick<RunView["steps"][number], "agent" | "stepNumber" | "kind" | "modelId" | "promptVersion" | "appetiteGuideVersion" | "toolCalls" | "latencyMs" | "tokenUsage">[] }) | null;
  decision: { decision: Decision; decidedBy: string; decidedRole: Role; decidedAt: string; rationale: string; isOverride: boolean; overrideCategory: string | null; resolvesReferral: boolean };
};
export type AuditRecord = Json<Omit<typeof t.auditRecords.$inferSelect, "snapshot">> & { snapshot: Snapshot; verified: boolean };

export async function auditRecord(id: string): Promise<AuditRecord | null> {
  const [r] = isUuid(id) ? await db.select().from(t.auditRecords).where(eq(t.auditRecords.id, id)) : [];
  return r ? plain({ ...r, verified: verifyRecord(r) }) : null;
}
export type GovernanceData = {
  records: AuditRecord[]; guides: { version: string; status: string; changeSummary: string; author: string; pdfPath: string | null; createdAt: string; effectiveDate: string }[];
  prompts: Json<typeof t.promptVersions.$inferSelect>[]; approvals: Json<typeof t.changeApprovals.$inferSelect>[]; cases: { id: string; name: string }[];
  runs: (Json<typeof t.evalRuns.$inferSelect> & { passed: number; done: number })[]; results: Json<typeof t.evalResults.$inferSelect>[];
  events: { id: number; submissionId: string | null; actor: string; role: string; action: string; createdAt: string }[];
};
export async function governanceData(): Promise<GovernanceData> {
  await activateDueGuides();
  const g = t.guideVersions, e = t.auditEvents;
  const records = await db.select().from(t.auditRecords).orderBy(desc(t.auditRecords.seq)).limit(200);
  const guides = await db.select({ version: g.version, status: g.status, changeSummary: g.changeSummary, author: g.author, pdfPath: g.pdfPath, createdAt: g.createdAt, effectiveDate: sql<string>`${g.content}->>'effectiveDate'` }).from(g).orderBy(desc(g.createdAt));
  const prompts = await db.select().from(t.promptVersions).orderBy(asc(t.promptVersions.agent), desc(t.promptVersions.version));
  const approvals = await db.select().from(t.changeApprovals).orderBy(desc(t.changeApprovals.createdAt));
  const cases = await db.select({ id: t.evalCases.id, name: t.evalCases.name }).from(t.evalCases).orderBy(asc(t.evalCases.id));
  const runs = await db.select().from(t.evalRuns).orderBy(desc(t.evalRuns.startedAt)).limit(10);
  const results = runs[0] ? await db.select().from(t.evalResults).where(eq(t.evalResults.runId, runs[0].id)).orderBy(asc(t.evalResults.caseId)) : [];
  const tally = await db.select({ runId: t.evalResults.runId, passed: sql<number>`count(*) filter (where ${t.evalResults.pass})::int`, done: sql<number>`count(*)::int` }).from(t.evalResults).groupBy(t.evalResults.runId);
  const events = await db.select({ id: e.id, submissionId: e.submissionId, actor: e.actor, role: e.role, action: e.action, createdAt: e.createdAt }).from(e).orderBy(desc(e.id)).limit(500);
  return plain({ records: records.map((r) => ({ ...r, verified: verifyRecord(r) })), guides, prompts, approvals, cases, runs: runs.map((r) => ({ ...r, passed: 0, done: 0, ...tally.find((x) => x.runId === r.id) })), results, events });
}
