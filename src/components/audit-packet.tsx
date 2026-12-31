"use client";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { AuditRecord } from "@/lib/queries";
import { agentResults } from "@/lib/agent-view";
import { DECISION_LABEL, FIELD_LABEL, money, MONEY_FIELDS, OVERRIDE_CATEGORIES, parseMoney, ROLE_LABEL } from "@/lib/types";
import { fmtDate, fmtStamp } from "@/lib/utils";
import { AgentNodes } from "./pipeline-strip";
import { Badge, DecisionBadge } from "./ui/badge";

/** One decision, explained from its frozen snapshot. Used on screen and in print. */
export function AuditPacket({ r, print }: { r: AuditRecord; print?: boolean }) {
  const s = r.snapshot, x = s.extraction, dec = s.decision;
  const models = [...new Set(s.agentRun?.steps.filter((k) => k.kind === "llm").map((k) => `${k.agent} ${k.promptVersion} on ${k.modelId}`))];
  return (
    <article className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="cite text-ink-3">{r.submissionRef} · record {r.seq}</p><h2 className="display text-title">{r.insuredName}</h2><p className="mt-1 text-ink-2">{s.submission.brokerFirm}. Starts {fmtDate(s.submission.policyStartDate)}. TIV {money(s.submission.tiv)}.</p></div>
        <Badge tone={r.verified ? "ok" : "bad"}>{r.verified ? <ShieldCheck className="size-3.5" /> : <ShieldAlert className="size-3.5" />}{r.verified ? "Snapshot matches its hash" : "Snapshot does not match its hash"}</Badge></header>
      <Part title="Who decided, and why">
        <div className="flex flex-wrap items-center gap-2"><DecisionBadge d={dec.decision} /><span className="font-semibold">{dec.decidedBy}, {ROLE_LABEL[dec.decidedRole]}</span><span className="text-ink-3">{fmtStamp(dec.decidedAt)}</span>{dec.isOverride && <Badge tone="warn">Override</Badge>}{dec.resolvesReferral && <Badge tone="tier">Referral resolved</Badge>}</div>
        <p className="mt-2 whitespace-pre-wrap leading-relaxed">{dec.rationale}</p>
        {dec.overrideCategory && <p className="mt-1 text-ink-2">Override category: {OVERRIDE_CATEGORIES.find((o) => o.id === dec.overrideCategory)?.label}</p>}
      </Part>
      <Part title="What the agents recommended">
        <p><span className="font-semibold">{DECISION_LABEL[s.recommendation.recommendation]}</span>, using guide {s.guide.version} in force from {fmtDate(s.guide.effectiveDate)}. {s.recommendation.authorityReason}</p><p className="mt-1 text-ink-2">{s.recommendation.summary}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">{s.recommendation.findings.map((f, i) => <li key={i}><span className="cite">{f.sectionId} p.{f.page}</span> {f.outcome === "pass" ? "Meets guide" : f.outcome === "refer" ? "Refer" : "Decline"}: {f.explanation}</li>)}</ul>
      </Part>
      <Part title="What information we had">
        <ul className="space-y-1">{s.documents.map((d) => <li key={d.id} className="flex flex-wrap items-baseline gap-x-3"><a className="font-medium underline" href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer">{d.filename}</a><span className="cite break-all text-ink-3">sha256 {print ? d.sha256 : `${d.sha256.slice(0, 16)}…`}</span></li>)}</ul>
        <dl className="layout-facts mt-3">{x.fields.map((f) => <div key={f.key} className="contents"><dt className="border-line py-1.5 text-ink-3 sm:border-t">{FIELD_LABEL[f.key]}</dt><dd className="border-line py-1.5 sm:border-t">{MONEY_FIELDS.includes(f.key) ? money(parseMoney(f.value)) : f.key.endsWith("_date") ? fmtDate(f.value) : f.value} <span className="cite text-ink-3">{f.sourceFile} {f.location}</span>{f.correction && <span className="block text-xs text-ink-2">Corrected by {f.correction.by} from “{f.correction.originalValue}”: {f.correction.reason}</span>}</dd></div>)}</dl>
        <p className="mt-3 text-ink-2">{x.locations.length} scheduled locations, {money(x.sov?.computedTotal)}. {x.claims.length} claims, {money(x.claims.reduce((n, c) => n + c.incurred, 0))} incurred. {x.discrepancies.length ? x.discrepancies.map((d) => d.detail).join(" ") : "No differences between documents."}</p>
        {s.clearance && <p className="mt-1 text-ink-2">Clearance: {s.clearance.summary}</p>}
      </Part>
      <Part title="How it was prepared">
        {!print && <AgentNodes steps={s.agentRun?.steps ?? []} phase="finished" results={agentResults({ extraction: s.extraction, clearance: s.clearance, completeness: s.completeness, triage: s.recommendation }, false)} />}
        <ul className="mt-2 space-y-0.5">{models.map((m) => <li key={m} className="cite text-ink-2">{m}</li>)}</ul>
        <p className="mt-2 text-ink-2">{s.emails.filter((e) => e.status !== "superseded").map((e) => `${fmtStamp(e.sentAt)}: ${e.direction === "inbound" ? "received" : e.status === "sent" ? `sent, approved by ${e.approvedBy}` : "draft, not sent"} “${e.subject}”`).join(". ")}.</p>
      </Part>
      <footer className="cite space-y-0.5 break-all border-t border-line pt-3 text-ink-3"><p>Record hash {r.hash}</p><p>Previous hash {r.previousHash ?? "none, first record"}</p><p>Keep until {fmtDate(r.retainUntil)}</p></footer>
    </article>
  );
}
const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="break-inside-avoid-page"><h3 className="mb-2 text-card font-semibold">{title}</h3>{children}</section>;
