import { asc, desc, eq, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { HttpPolicyClient } from "./policy/client";
import { nextTier } from "./guide/evaluate";
import { latestRun, pickUnderwriter } from "./pipeline";
import { canonical, getSubmission, HttpError, logEvent, sha256 } from "./server-utils";
import { TIER_LABEL, type Decision, type OverrideCategory, type Role, type SubmissionStatus, type Tier } from "./types";

const LEVEL: Partial<Record<Role, number>> = { underwriter: 1, senior_underwriter: 2, cuo: 3 };
export const RETENTION_YEARS = 7;

export type AuthorityCheck = { allowed: boolean; reason: string; isOverride: boolean; resolvesReferral: boolean };
/** The Authority Matrix. The API enforces it and the decision bar shows it, from this one function. */
export function checkDecision(role: Role, decision: Decision, s: { status: SubmissionStatus; recommendation: Decision; requiredAuthority: Tier; complete: boolean }): AuthorityCheck {
  const level = LEVEL[role] ?? 0, need = LEVEL[s.requiredAuthority]!;
  const resolvesReferral = s.recommendation === "refer" && decision !== "refer" && level >= need;
  // Passing a file up because it is above your limit follows the matrix; it does not disagree with the agent.
  const authorityReferral = decision === "refer" && s.recommendation === "quote" && level < need;
  const isOverride = decision !== s.recommendation && !resolvesReferral && !authorityReferral;
  const no = (reason: string): AuthorityCheck => ({ allowed: false, reason, isOverride, resolvesReferral });
  if (!level) return no("Only an underwriter, senior underwriter or the CUO can decide.");
  if (["quoted", "declined"].includes(s.status)) return no("A final decision has already been recorded.");
  if (["received", "processing", "failed"].includes(s.status)) return no("The agents have not finished preparing this file.");
  if (s.status === "assistant_review") return no("An assistant still has to confirm flagged values.");
  if (decision === "quote" && !s.complete) return no("Required information is still missing, so this cannot be quoted yet.");
  if (decision === "quote" && level < need) return no(`This needs ${TIER_LABEL[s.requiredAuthority]} authority to quote. Refer it instead.`);
  if (decision === "refer" && role === "cuo") return no("The CUO is the final authority. Quote or decline.");
  return { allowed: true, reason: "Within your authority.", isOverride, resolvesReferral };
}

export async function recordDecision(submissionId: string, user: { id: string; name: string; role: Role }, input: { decision: Decision; rationale: string; overrideCategory?: OverrideCategory | null }) {
  const s0 = await getSubmission(submissionId);
  const run = await latestRun(submissionId);
  // Chosen before the transaction, so the transaction never waits on a second connection.
  let referral: { assignedTo: string | null; authorityTier: Tier; to: Tier } | null = null;
  if (input.decision === "refer" && s0.triage && LEVEL[user.role]) {
    const mine = user.role as Tier, need = s0.triage.requiredAuthority, to = LEVEL[need]! > LEVEL[mine]! ? need : nextTier(mine);
    referral = { assignedTo: await pickUnderwriter(to, s0.triage.industryClass, s0.id), authorityTier: to, to };
  }
  const record = await db.transaction(async (tx) => {
    const [s] = await tx.select().from(t.submissions).where(eq(t.submissions.id, s0.id)).for("update");
    if (!s.triage || !s.extraction || !s.completeness) throw new HttpError(409, "The agents have not finished preparing this file.");
    const check = checkDecision(user.role, input.decision, { status: s.status, recommendation: s.triage.recommendation, requiredAuthority: s.triage.requiredAuthority, complete: s.completeness.complete });
    if (!check.allowed) throw new HttpError(403, check.reason);
    if (check.isOverride && !input.overrideCategory) throw new HttpError(422, "You are overriding the agent recommendation. Choose an override category.");
    const [docs, mails, [guide], [assignee]] = await Promise.all([
      tx.select({ id: t.documents.id, filename: t.documents.filename, sha256: t.documents.sha256, size: t.documents.size, receivedAt: t.documents.createdAt }).from(t.documents).where(eq(t.documents.submissionId, s.id)).orderBy(asc(t.documents.createdAt)),
      tx.select().from(t.emails).where(eq(t.emails.submissionId, s.id)).orderBy(asc(t.emails.sentAt)),
      tx.select().from(t.guideVersions).where(eq(t.guideVersions.version, s.triage.guideVersion)),
      tx.select().from(t.users).where(eq(t.users.id, s.assignedTo ?? "")),
    ]);
    const now = new Date();
    const cited = new Set(s.triage.findings.map((f) => f.sectionId));
    const snapshot = JSON.parse(JSON.stringify({
      schemaVersion: 1, capturedAt: now,
      submission: { id: s.id, ref: s.ref, insuredName: s.insuredName, brokerFirm: s.brokerFirm, brokerEmail: s.brokerEmail, policyStartDate: s.policyStartDate, tiv: s.tiv, receivedAt: s.receivedAt, readyAt: s.readyAt, policySystemId: s.policySystemId, assignedTo: assignee?.name ?? null },
      documents: docs, emails: mails, extraction: s.extraction, clearance: s.clearance, completeness: s.completeness, recommendation: s.triage,
      guide: { version: s.triage.guideVersion, effectiveDate: guide?.content.effectiveDate, citedSections: guide?.content.sections.filter((x) => cited.has(x.id)) ?? [] },
      agentRun: run && { id: run.id, trigger: run.trigger, startedAt: run.startedAt, finishedAt: run.finishedAt, steps: run.steps.map((x) => ({ agent: x.agent, stepNumber: x.stepNumber, kind: x.kind, modelId: x.modelId, promptVersion: x.promptVersion, appetiteGuideVersion: x.appetiteGuideVersion, toolCalls: x.toolCalls, latencyMs: x.latencyMs, tokenUsage: x.tokenUsage })) },
      decision: { decision: input.decision, decidedBy: user.name, decidedRole: user.role, decidedAt: now, rationale: input.rationale, isOverride: check.isOverride, overrideCategory: check.isOverride ? input.overrideCategory : null, resolvesReferral: check.resolvesReferral },
    }));
    // One chain across all records, so a removed or edited record is detectable.
    await tx.execute(sql`select pg_advisory_xact_lock(7302)`);
    const [prev] = await tx.select({ hash: t.auditRecords.hash }).from(t.auditRecords).orderBy(desc(t.auditRecords.seq)).limit(1);
    const previousHash = prev?.hash ?? null;
    const retainUntil = new Date(now); retainUntil.setUTCFullYear(retainUntil.getUTCFullYear() + RETENTION_YEARS);
    const [rec] = await tx.insert(t.auditRecords).values({
      submissionId: s.id, submissionRef: s.ref, insuredName: s.insuredName, recommendation: s.triage.recommendation, decision: input.decision, decidedBy: user.name, decidedRole: user.role,
      rationale: input.rationale, isOverride: check.isOverride, overrideCategory: check.isOverride ? input.overrideCategory : null, snapshot, previousHash, hash: sha256(`${previousHash ?? ""}|${canonical(snapshot)}`), retainUntil, createdAt: now,
    }).returning();

    const status: SubmissionStatus = input.decision === "quote" ? "quoted" : input.decision === "decline" ? "declined" : "referred";
    await tx.update(t.submissions).set({ status, ...(referral ? { assignedTo: referral.assignedTo, authorityTier: referral.to, triage: { ...s.triage, requiredAuthority: referral.to } } : { decidedAt: now }) }).where(eq(t.submissions.id, s.id));
    await logEvent({ submissionId: s.id, actor: user.name, role: user.role, action: `decision.${input.decision}`, detail: { recordId: rec.id, isOverride: check.isOverride, overrideCategory: rec.overrideCategory, rationale: input.rationale } }, tx);
    return { rec, status, s };
  });
  // The decision stands even if the policy system is down; the failure is logged for a retry.
  let policySync: "ok" | "failed" = "ok";
  try {
    const { s, status } = record;
    await new HttpPolicyClient().upsertSubmission({ externalRef: s.ref, insuredName: s.insuredName, state: s.extraction!.fields.find((f) => f.key === "state")?.value ?? "", brokerFirm: s.brokerFirm, effectiveDate: s.policyStartDate, tiv: s.tiv, status: status as "quoted" | "declined" | "referred" });
  } catch (e) {
    policySync = "failed";
    await logEvent({ submissionId, actor: "Policy sync", role: "system", action: "policy.sync_failed", detail: { error: (e as Error).message } });
  }
  return { recordId: record.rec.id, status: record.status, isOverride: record.rec.isOverride, policySync };
}
export const verifyRecord = (r: { snapshot: unknown; previousHash: string | null; hash: string }) => sha256(`${r.previousHash ?? ""}|${canonical(r.snapshot)}`) === r.hash;
