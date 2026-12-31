import { and, asc, eq, gt } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, t } from "@/db";
import type { EvalCheck, EvalExpected } from "@/db/schema";
import { providerStatus } from "./agents/provider";
import { withoutKey } from "./agents/runtime";
import { activeConfig, assertCapacity, runAgents, type PipelineResult } from "./pipeline";
import { parseDocument } from "./parsing/parse";
import type { OwnKey } from "./own-key";
import type { SourceDoc } from "./parsing/types";
import { MemoryPolicyClient } from "./policy/client";
import { sampleByKey, SEED_ACCOUNTS, type Sample } from "./samples/definitions";
import { HttpError } from "./server-utils";
import { field, parseMoney, type FieldKey } from "./types";

export async function sampleDocs(s: Sample): Promise<SourceDoc[]> {
  const names = [s.files.application, s.files.note, s.files.lossRuns, s.sov.file];
  const docs: SourceDoc[] = [];
  for (const n of names) docs.push({ id: n, filename: n, receivedOrder: 1, parsed: (await parseDocument(n, new Uint8Array(await readFile(path.join(process.cwd(), "public", "samples", s.folder, n))))).parsed });
  docs.push({ id: "Email.txt", filename: "Email.txt", receivedOrder: 1, parsed: { kind: "email", text: `From: ${s.broker.email}\nSubject: ${s.subject}\n\n${s.note.join("\n\n")}` } });
  return docs;
}

export function score(e: EvalExpected, r: PipelineResult) {
  const checks: EvalCheck[] = [];
  const add = (name: string, expected: unknown, actual: unknown, pass = String(expected) === String(actual)) => checks.push({ name, expected: String(expected), actual: String(actual ?? "not found"), pass });
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [k, v] of Object.entries(e.fields)) {
    const got = field(r.extraction, k as FieldKey)?.value;
    add(`Field: ${k}`, v, got, typeof v === "number" ? parseMoney(got) === v : norm(got ?? "") === norm(v));
  }
  add("Schedule locations", e.locationCount, r.extraction.locations.length);
  add("Schedule TIV", e.tiv, r.extraction.tiv);
  add("Claims count", e.claimsCount, r.extraction.claims.length);
  const extraction = checks.filter((c) => c.pass).length / checks.length;
  const cited = [...r.extraction.fields, ...r.extraction.claims];
  const provenance = cited.length ? cited.filter((c) => c.verified).length / cited.length : 0;
  add("Provenance verified", "at least 95%", `${Math.round(provenance * 100)}%`, provenance >= 0.95);
  add("Missing items", [...e.missing].sort().join(", ") || "none", r.completeness.missing.map((m) => m.id).sort().join(", ") || "none");
  add("TIV discrepancy flagged", e.discrepancy, r.extraction.discrepancies.some((d) => d.id === "tiv-application-vs-sov"));
  add("Clearance", e.clearance, r.clearance.status);
  add("Recommendation", e.recommendation, r.triage.recommendation);
  add("Authority", e.authority, r.triage.requiredAuthority);
  const sections = r.triage.findings.map((f) => f.sectionId);
  add("Guide citations", e.citedSections.join(", "), sections.join(", "), e.citedSections.every((c) => sections.includes(c)));
  return { checks, extraction, provenance, pass: checks.every((c) => c.pass) };
}

export async function startEval(triggeredBy: string, own?: OwnKey, caseIds?: string[]) {
  await assertCapacity(own);
  const [live] = await db.select({ id: t.evalRuns.id }).from(t.evalRuns).where(and(eq(t.evalRuns.status, "running"), gt(t.evalRuns.startedAt, new Date(Date.now() - 10 * 60_000)))).limit(1);
  if (live) throw new HttpError(409, "An evaluation is already running.");
  const all = await db.select().from(t.evalCases).orderBy(asc(t.evalCases.id));
  const cases = caseIds?.length ? all.filter((c) => caseIds.includes(c.id)) : all;
  if (!cases.length) throw new HttpError(422, "No matching evaluation cases.");
  const cfg = await activeConfig(), p = providerStatus(own);
  const [run] = await db.insert(t.evalRuns).values({ modelId: `${p.provider}/${p.modelId}`, promptVersions: Object.fromEntries(Object.entries(cfg.prompts).map(([k, v]) => [k, v.version])), guideVersion: cfg.guide.version, triggeredBy, total: cases.length }).returning();
  return { run, cases };
}

/** Runs the same agent code as production against the gold cases, four at a time. */
export async function executeEval(runId: string, cases: (typeof t.evalCases.$inferSelect)[], own?: OwnKey) {
  try {
    const cfg = await activeConfig(), queue = [...cases];
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        const started = performance.now();
        const [ar] = await db.insert(t.agentRuns).values({ evalRunId: runId, trigger: `eval:${c.id}`, ownKey: !!own }).returning();
        try {
          const s = sampleByKey(c.sampleKey);
          if (!s) throw new Error(`Unknown sample ${c.sampleKey}`);
          // The rival-broker case needs the first broker's submission already on record.
          const prior = s.key === "tolland-carrow" ? [{ id: "SUB-EVAL-0", externalRef: "EVAL-PIKE", insuredName: "Tolland Furniture Co.", state: "NC", brokerFirm: "Pike and Lowe", effectiveDate: "2027-01-08", tiv: 6_400_000, status: "registered", receivedAt: "2026-12-29T13:05:00Z" }] : [];
          const r = await runAgents({ runId: ar.id, policy: new MemoryPolicyClient(SEED_ACCOUNTS, prior), own, ...cfg }, { ref: `EVAL-${c.id}`, insuredName: s.insured, brokerFirm: s.broker.firm, receivedAt: new Date(s.receivedAt) }, await sampleDocs(s));
          const g = score(c.expected, r);
          await db.insert(t.evalResults).values({ runId, caseId: c.id, pass: g.pass, extractionAccuracy: g.extraction, provenanceRate: g.provenance, checks: g.checks, latencyMs: Math.round(performance.now() - started) });
          await db.update(t.agentRuns).set({ status: "completed", finishedAt: new Date() }).where(eq(t.agentRuns.id, ar.id));
        } catch (e) {
          const error = withoutKey((e as Error).message, own).slice(0, 1000);
          await db.insert(t.evalResults).values({ runId, caseId: c.id, pass: false, extractionAccuracy: 0, provenanceRate: 0, checks: [], latencyMs: Math.round(performance.now() - started), error });
          await db.update(t.agentRuns).set({ status: "failed", error, finishedAt: new Date() }).where(eq(t.agentRuns.id, ar.id));
        }
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    await db.update(t.evalRuns).set({ status: "completed", finishedAt: new Date() }).where(eq(t.evalRuns.id, runId));
  } catch (e) {
    console.error(e);
    await db.update(t.evalRuns).set({ status: "failed", finishedAt: new Date() }).where(eq(t.evalRuns.id, runId));
  }
}
