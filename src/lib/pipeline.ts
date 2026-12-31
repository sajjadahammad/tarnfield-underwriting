import { activateDueGuides } from "./guide/schedule";
import { and, asc, count, desc, eq, gt, inArray, notInArray, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { clearanceAgent } from "./agents/clearance";
import { completenessAgent, type Draft } from "./agents/completeness";
import { extractionAgent, reconcile } from "./agents/extraction";
import { agentTimeoutMs, providerStatus } from "./agents/provider";
import type { AgentName } from "./agents/prompts";
import { withoutKey, type AgentContext } from "./agents/runtime";
import { triageAgent } from "./agents/triage";
import type { OwnKey } from "./own-key";
import type { SourceDoc } from "./parsing/types";
import { HttpPolicyClient, type PolicyClient } from "./policy/client";
import { HttpError, logEvent } from "./server-utils";
import { CLOSED_STATUSES, field, type Clearance, type Completeness, type Extraction, type SubmissionStatus, type Tier, type Triage } from "./types";

type Stage = "extraction" | "completeness";
/** After this a run is taken as dead. Long enough for all four agents to use their full time. */
const staleMs = () => Math.max(10 * 60_000, 4 * agentTimeoutMs());
export const INBOX_ADDRESS = "submissions@tarnfield.example";

export async function activeConfig() {
  await activateDueGuides();
  const [[guide], prompts] = await Promise.all([
    db.select().from(t.guideVersions).where(eq(t.guideVersions.status, "active")),
    db.select().from(t.promptVersions).where(eq(t.promptVersions.status, "active")),
  ]);
  if (!guide || prompts.length < 4) throw new HttpError(503, "The database is not seeded. Run `npm run db:setup`.");
  return { guide: guide.content, prompts: Object.fromEntries(prompts.map((p) => [p.agent, { version: p.version, body: p.body }])) as AgentContext["prompts"] };
}

export async function loadDocs(submissionId: string): Promise<SourceDoc[]> {
  const rows = await db.select({ id: t.documents.id, filename: t.documents.filename, parsed: t.documents.parsed, createdAt: t.documents.createdAt })
    .from(t.documents).where(eq(t.documents.submissionId, submissionId)).orderBy(asc(t.documents.createdAt), asc(t.documents.filename));
  return rows.map((d) => ({ id: d.id, filename: d.filename, parsed: d.parsed, receivedOrder: 1 + rows.filter((o) => o.createdAt < d.createdAt).length }));
}

export async function assertCapacity(own?: OwnKey) {
  const p = providerStatus(own);
  if (!p.ready) throw new HttpError(424, p.problem!); // The browser answers 424 with the AI setup window.
  // The limit protects the server's bill. People on their own key pay for their own runs.
  if (own) return;
  const max = Number(process.env.MAX_AGENT_RUNS_PER_DAY || 200);
  const [{ n }] = await db.select({ n: count() }).from(t.agentRuns).where(and(eq(t.agentRuns.ownKey, false), gt(t.agentRuns.startedAt, new Date(Date.now() - 864e5))));
  if (n >= max) throw new HttpError(429, `The daily limit of ${max} agent runs has been reached. Try again tomorrow or raise MAX_AGENT_RUNS_PER_DAY.`);
}

/** Claims the submission and creates the run. Call `executeRun` afterwards, usually inside `after()`. */
export async function startRun(submissionId: string, trigger: string, own?: OwnKey): Promise<string> {
  await assertCapacity(own);
  return db.transaction(async (tx) => {
    const [s] = await tx.select({ status: t.submissions.status }).from(t.submissions).where(eq(t.submissions.id, submissionId)).for("update");
    if (!s) throw new HttpError(404, "Submission not found.");
    if (CLOSED_STATUSES.includes(s.status)) throw new HttpError(409, "This submission has a final decision, so it cannot be processed again.");
    if (s.status === "processing") {
      const [live] = await tx.select({ id: t.agentRuns.id }).from(t.agentRuns).where(and(eq(t.agentRuns.submissionId, submissionId), eq(t.agentRuns.status, "running"), gt(t.agentRuns.startedAt, new Date(Date.now() - staleMs())))).limit(1);
      if (live) throw new HttpError(409, "The agents are already working on this submission.");
      await tx.update(t.agentRuns).set({ status: "failed", error: "The run stopped before it finished.", finishedAt: new Date() }).where(and(eq(t.agentRuns.submissionId, submissionId), eq(t.agentRuns.status, "running")));
    }
    await tx.update(t.submissions).set({ status: "processing" }).where(eq(t.submissions.id, submissionId));
    const [run] = await tx.insert(t.agentRuns).values({ submissionId, trigger, ownKey: !!own }).returning({ id: t.agentRuns.id });
    return run.id;
  });
}

export type PipelineResult = { extraction: Extraction; clearance: Clearance; policySystemId: string; completeness: Completeness; draft: Draft | null; triage: Triage };
type Subject = { ref: string; insuredName: string; brokerFirm: string; receivedAt: Date };

/** The four agents in order. Used unchanged by live submissions and by evals. */
export async function runAgents(ctx: AgentContext, s: Subject, docs: SourceDoc[], o: { prior?: { extraction: Extraction; clearance: Clearance; policySystemId: string }; onStage?: (p: Partial<PipelineResult>) => Promise<void> } = {}): Promise<PipelineResult> {
  const extraction = o.prior?.extraction ?? (await extractionAgent(ctx, docs));
  await o.onStage?.({ extraction });
  const { clearance, policySystemId } = o.prior ?? (await clearanceAgent(ctx, s, extraction));
  await o.onStage?.({ clearance, policySystemId });
  const { completeness, draft } = await completenessAgent(ctx, s, extraction, docs);
  await o.onStage?.({ completeness });
  const triage = await triageAgent(ctx, extraction, completeness);
  return { extraction, clearance, policySystemId, completeness, draft, triage };
}

function keepCorrections(next: Extraction, prev: Extraction | null): Extraction {
  for (const old of prev?.fields ?? []) {
    if (!old.correction) continue;
    const f = next.fields.find((x) => x.key === old.key);
    // A human correction stands until the source itself changes.
    if (f && f.value === old.correction.originalValue) { f.value = old.value; f.correction = old.correction; }
    if (!f) next.fields.push(old);
  }
  return next;
}
const columns = (x: Extraction) => ({ insuredName: field(x, "insured_name")?.value, brokerFirm: field(x, "broker_firm")?.value, policyStartDate: field(x, "policy_start_date")?.value ?? null, tiv: x.tiv });
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export async function executeRun(runId: string, submissionId: string, own?: OwnKey, from: Stage = "extraction", policy: PolicyClient = new HttpPolicyClient()): Promise<void> {
  try {
    const [[s], cfg, docs] = await Promise.all([db.select().from(t.submissions).where(eq(t.submissions.id, submissionId)), activeConfig(), loadDocs(submissionId)]);
    const ctx: AgentContext = { runId, policy, own, ...cfg };
    const prior = from === "completeness" && s.extraction && s.clearance && s.policySystemId ? { extraction: s.extraction, clearance: s.clearance, policySystemId: s.policySystemId } : undefined;
    const r = await runAgents(ctx, s, docs, {
      prior,
      onStage: async (p) => {
        if (p.extraction && !prior) keepCorrections(p.extraction, s.extraction);
        if (p.extraction) p.extraction.discrepancies = reconcile(p.extraction);
        await db.update(t.submissions).set(clean({ ...p, ...(p.extraction ? columns(p.extraction) : {}) })).where(eq(t.submissions.id, submissionId));
      },
    });

    const status: SubmissionStatus = !r.completeness.complete ? "incomplete" : r.completeness.reviewFlags.length ? "assistant_review" : "ready";
    const assignedTo = await pickUnderwriter(r.triage.requiredAuthority, r.triage.industryClass, submissionId);
    await db.transaction(async (tx) => {
      await tx.update(t.emails).set({ status: "superseded" }).where(and(eq(t.emails.submissionId, submissionId), eq(t.emails.status, "pending_approval")));
      if (r.draft) await tx.insert(t.emails).values({
        submissionId, direction: "outbound", status: "pending_approval", messageId: `<draft-${crypto.randomUUID()}@tarnfield.example>`,
        fromAddress: INBOX_ADDRESS, toAddress: s.brokerEmail, subject: r.draft.subject, body: r.draft.body, draftBody: r.draft.body,
      });
      await tx.update(t.submissions).set({ triage: r.triage, authorityTier: r.triage.requiredAuthority, assignedTo, status, readyAt: status === "ready" ? new Date() : null }).where(eq(t.submissions.id, submissionId));
      await tx.update(t.agentRuns).set({ status: "completed", finishedAt: new Date() }).where(eq(t.agentRuns.id, runId));
      await logEvent({ submissionId, actor: "Agent pipeline", role: "agent", action: "pipeline.completed", detail: { runId, status, recommendation: r.triage.recommendation, guideVersion: r.triage.guideVersion } }, tx);
    });
  } catch (e) {
    console.error("Pipeline failed", own ? withoutKey(String(e), own) : e);
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e;
    const error = withoutKey(cause instanceof Error ? cause.message : String(cause), own);
    await db.update(t.agentRuns).set({ status: "failed", error: error.slice(0, 1000), finishedAt: new Date() }).where(eq(t.agentRuns.id, runId));
    await db.update(t.submissions).set({ status: "failed" }).where(eq(t.submissions.id, submissionId));
    await logEvent({ submissionId, actor: "Agent pipeline", role: "agent", action: "pipeline.failed", detail: { runId, error: error.slice(0, 500) } });
  }
}

/** Authority tier first, then specialty, then the shortest open queue. */
export async function pickUnderwriter(tier: Tier, industryClass: string, submissionId: string): Promise<string | null> {
  const people = await db.select().from(t.users).where(eq(t.users.role, tier));
  if (!people.length) return null;
  const load = await db.select({ id: t.submissions.assignedTo, n: count() }).from(t.submissions)
    .where(and(inArray(t.submissions.assignedTo, people.map((p) => p.id)), notInArray(t.submissions.status, CLOSED_STATUSES), sql`${t.submissions.id} <> ${submissionId}`)).groupBy(t.submissions.assignedTo);
  const n = (id: string) => load.find((l) => l.id === id)?.n ?? 0;
  const fit = (p: (typeof people)[number]) => (p.specialties.some((s) => industryClass.startsWith(s)) ? 0 : 1);
  return people.sort((a, b) => fit(a) - fit(b) || n(a.id) - n(b.id) || a.id.localeCompare(b.id))[0].id;
}

export async function latestRun(submissionId: string) {
  const [run] = await db.select().from(t.agentRuns).where(eq(t.agentRuns.submissionId, submissionId)).orderBy(desc(t.agentRuns.startedAt)).limit(1);
  if (!run) return null;
  return { ...run, steps: await db.select().from(t.agentSteps).where(eq(t.agentSteps.runId, run.id)).orderBy(asc(t.agentSteps.id)) };
}
export type RunWithSteps = NonNullable<Awaited<ReturnType<typeof latestRun>>>;
export type { AgentName };
