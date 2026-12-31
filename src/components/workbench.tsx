"use client";
import { ArrowLeft, ArrowRight, Check, Pencil, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { api, useAction, useLive } from "@/lib/client";
import type { Detail } from "@/lib/queries";
import { DECISION_LABEL, FIELD_LABEL, LOCATION_FIELD_LABEL, LOCATION_FIELDS, MONEY_FIELDS, money, parseMoney, ROLE_LABEL, type ExtractedField, type LocationField, type Role } from "@/lib/types";
import { cn, fmtDate, fmtStamp } from "@/lib/utils";
import { nextStep } from "@/lib/workflow";
import { ClearanceCard, SyncCard } from "./clearance";
import { DecisionBar } from "./decision-bar";
import { EmailThread } from "./email-thread";
import { NextStepBar } from "./next-step";
import { PipelineStrip } from "./pipeline-strip";
import { SourceChip, SourceProvider, SourceValue, SourceViewer, useSource, type ViewDoc } from "./source";
import { Badge, DecisionBadge, StartBadge, StatusBadge, TierBadge, type Tone } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/fields";
import { Sheet } from "./ui/sheet";
import { Skeleton, SkeletonText } from "./ui/skeleton";
import { LinkSpinner } from "./ui/spinner";

const GUIDE = "guide";
export function Workbench({ d, user, next, guidePdf }: { d: Detail; user: { id: string; role: Role }; next: { id: string; name: string } | null; guidePdf: string | null }) {
  const role = user.role, x = d.extraction, settled = !!x && d.status !== "processing" && d.status !== "failed";
  const step = nextStep({ status: d.status, pendingDraft: d.emails.some((e) => e.status === "pending_approval"), authority: d.authorityTier, assignedTo: d.assignedTo, underwriter: d.underwriter }, user);
  useLive(d.status === "processing");
  const docs: ViewDoc[] = [...d.documents.map((x) => ({ id: x.id, filename: x.filename, parsed: x.parsed, url: `/api/documents/${x.id}` })), ...(guidePdf ? [{ id: GUIDE, filename: `Appetite Guide ${d.triage?.guideVersion}`, parsed: { kind: "pdf" as const, pages: [] }, url: guidePdf }] : [])];
  return (
    <SourceProvider>
      <div className="space-y-4">
        <Header d={d} next={next} />
        <div className="layout-workbench">
          <div className="min-w-0 space-y-4">
            {x && <Jump links={[["alerts", "Alerts", hasAlerts(d)], ["recommendation", "Recommendation", !!d.triage], ["details", "Details", true], ["schedule", "Schedule", !!x.locations.length], ["claims", "Claims", true], ["emails", "Emails", true], ["agents", "Agents", true]]} />}
            {step && (step.kind === "email" || d.status === "awaiting_broker") && <NextStepBar step={step}><Button asChild size="sm"><a href="#emails">{step.mine ? "Review the draft" : "Open emails"}</a></Button></NextStepBar>}
            {/* Once the agents have finished, how they got there matters less than what they found. */}
            {!settled && <div id="agents" className="scroll-mt-36"><PipelineStrip d={d} /></div>}
            {d.status === "assistant_review" && <ReviewFlags d={d} role={role} />}
            <Alerts d={d} />
            {d.triage && <Recommendation d={d} hasGuide={!!guidePdf} />}
            {!d.extraction && d.status === "processing" && <PendingCards />}
            {d.extraction && <><FieldsCard d={d} role={role} /><Schedule d={d} /><Claims d={d} /></>}
            <div className="grid gap-4 md:grid-cols-2"><ClearanceCard d={d} /><SyncCard d={d} role={role} /></div>
            <section id="emails" className="scroll-mt-36"><h2 className="display mb-3 text-title-sm">Broker emails</h2><EmailThread key={d.emails.length} d={d} role={role} /></section>
            {settled && <div id="agents" className="scroll-mt-36"><PipelineStrip d={d} /></div>}
            <DecisionBar key={`${d.status}:${role}`} d={d} role={role} next={next} />
          </div>
          <div className="pane-sticky flex min-h-0 flex-col *:min-h-0 *:flex-1"><SourceViewer docs={docs} /></div>
        </div>
      </div>
    </SourceProvider>
  );
}
/** Holds the place of the results while the first run is still reading. */
const PendingCards = () => <>{["Extracted details", "Schedule of values"].map((t) => <section key={t} aria-busy="true" className="card p-5"><h2 className="mb-4 text-card font-semibold">{t}</h2><SkeletonText lines={5} /></section>)}</>;
/** Jumps to a part of a long file. */
const Jump = ({ links }: { links: [id: string, label: string, show: boolean][] }) => <nav aria-label="On this page" className="sticky top-24 z-20 hidden gap-5 overflow-x-auto border-b border-line-strong bg-canvas py-2 sm:flex lg:top-14">{links.filter((l) => l[2]).map(([id, label]) => <a key={id} href={`#${id}`} className="whitespace-nowrap text-xs font-medium text-ink-2 hover:text-ink hover:underline">{label}</a>)}</nav>;
function Header({ d, next }: { d: Detail; next: { id: string; name: string } | null }) {
  return (
    <header className="pb-1">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><Link href="/queue" className="caption inline-flex items-center gap-1 hover:text-ink"><ArrowLeft className="size-3.5" />Queue</Link>{next && <Link href={`/submissions/${next.id}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2 hover:text-ink"><LinkSpinner />Next for you: {next.name}<ArrowRight className="size-3.5" /></Link>}</div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="display text-title-lg">{d.insuredName}</h1><p className="mt-1.5 text-ink-2">{d.brokerFirm} <span className="cite ml-2 text-ink-3">{d.ref}{d.policySystemId && ` · ${d.policySystemId}`}</span></p></div>
        <dl className="flex flex-wrap items-end gap-x-7 gap-y-3">
          <Stat k="Policy start"><span className="tabular-nums">{fmtDate(d.policyStartDate)}</span><StartBadge days={d.days} /></Stat>
          <Stat k="Total insured value"><span className="tabular-nums">{d.tiv == null && d.status === "processing" ? <Skeleton className="h-4 w-24" /> : money(d.tiv)}</span>{d.authorityTier && <TierBadge tier={d.authorityTier} />}</Stat>
          <Stat k="Agent recommendation">{d.triage ? <DecisionBadge d={d.triage.recommendation} /> : d.status === "processing" ? <Skeleton className="h-4 w-20" /> : "—"}</Stat>
          <Stat k="Status"><StatusBadge s={d.status} /></Stat>
        </dl>
      </div>
    </header>
  );
}
const Stat = ({ k, children }: { k: string; children: React.ReactNode }) => <div><dt className="caption mb-1">{k}</dt><dd className="flex min-h-6 items-center gap-2 text-card font-semibold">{children}</dd></div>;

const RECOMMENDS = { quote: "Agents recommend quoting", decline: "Agents recommend declining", refer: "Agents recommend a referral" };
const OUTCOME: Record<"pass" | "refer" | "decline", [string, Tone]> = { pass: ["Meets guide", "ok"], refer: ["Refer", "warn"], decline: ["Decline", "bad"] };
function Recommendation({ d, hasGuide }: { d: Detail; hasGuide: boolean }) {
  const t = d.triage!, { show } = useSource(), [all, setAll] = useState(false);
  const key = t.findings.filter((f) => f.outcome !== "pass"), rows = all || !key.length ? t.findings : key;
  return (
    <section id="recommendation" className="card scroll-mt-36 p-5">
      <div className="flex flex-wrap items-center gap-2"><h2 className="display mr-1 text-title">{RECOMMENDS[t.recommendation]}</h2>{d.completeness && !d.completeness.complete && <Badge tone="warn">Preliminary until information is complete</Badge>}</div>
      <p className="mt-2 max-w-prose leading-relaxed text-ink-2">{t.summary}</p>
      <p className="mt-2 text-ink-2">{t.authorityReason}</p>
      {t.guardrail && <p className="mt-3 rounded-control bg-warn-bg px-3 py-2 text-warn">{t.guardrail}</p>}
      <ul className="mt-4 divide-y divide-line border-t border-line">{rows.map((f, i) => (
        <li key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 py-2.5 sm:flex-nowrap">
          <span className="w-24 shrink-0">{f.outcome === "pass" ? <span className="inline-flex items-center gap-1 text-xs text-ok"><Check aria-hidden className="size-3.5" />{OUTCOME.pass[0]}</span> : <Badge tone={OUTCOME[f.outcome][1]}>{OUTCOME[f.outcome][0]}</Badge>}</span>
          <p className="min-w-0 flex-1"><span className="font-medium">{f.title}. </span><span className="text-ink-2">{f.explanation}</span></p>
          <button type="button" disabled={!hasGuide} onClick={() => show(GUIDE, `p.${f.page}`, f.title)} className="cite inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-subtle px-1.5 py-0.5 text-ink-2 hover:border-sky-200 hover:bg-sky-50 hover:text-source">Guide {f.sectionId} · p.{f.page}</button>
        </li>))}</ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="cite text-ink-3">Guide {t.guideVersion}</p>{key.length > 0 && t.findings.length > key.length && <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Show exceptions only" : `Show all ${t.findings.length} checks`}</Button>}</div>
    </section>
  );
}
function ReviewFlags({ d, role }: { d: Detail; role: Role }) {
  const { busy, run } = useAction();
  return (
    <section className="rounded-card border border-warn-dot/40 bg-warn-bg p-4 text-warn">
      <h2 className="text-card font-semibold">Check these values before hand-off</h2>
      <ul className="mt-1 list-disc pl-5">{d.completeness?.reviewFlags.map((f) => <li key={f}>{f}</li>)}</ul>
      <Button className="mt-3" variant="primary" loading={!!busy} disabled={role !== "assistant"} onClick={() => void run("handoff", () => api(`/api/submissions/${d.id}/handoff`), "Handed to the underwriter")}>Confirm and hand off</Button>
      {role !== "assistant" && <p className="mt-2 text-xs">Only an assistant can confirm these.</p>}
    </section>
  );
}
const hasAlerts = (d: Detail) => !!d.extraction?.discrepancies.length || d.clearance?.status === "competing_broker" || !!d.completeness?.missing.length;
function Alerts({ d }: { d: Detail }) {
  const c = d.clearance, x = d.extraction?.discrepancies ?? [], missing = d.completeness?.missing ?? [];
  if (!hasAlerts(d)) return null;
  return (
    <section id="alerts" aria-label="Alerts" className="scroll-mt-36 space-y-2">
      {c?.status === "competing_broker" && <Alert tone="bad" title="Another broker has an open submission for this insured"><p>{c.summary}</p><p className="mt-1 font-medium">{c.recommendedAction}</p></Alert>}
      {x.map((k) => <Alert key={k.id} tone={k.severity === "info" ? "warn" : "bad"} title={k.title}><p>{k.detail}</p><div className="mt-2 flex flex-wrap gap-1.5">{k.sources.map((s, i) => <SourceChip key={i} p={s} />)}</div></Alert>)}
      {missing.map((m) => <Alert key={m.id} tone="warn" title={`Missing: ${m.label}`}><p>{m.detail}</p></Alert>)}
    </section>
  );
}
const Alert = ({ tone, title, children }: { tone: "warn" | "bad"; title: string; children: React.ReactNode }) => <div className={cn("flex gap-3 rounded-item px-4 py-3", tone === "bad" ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn")}><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /><div><h3 className="font-semibold">{title}</h3>{children}</div></div>;

const showField = (f: ExtractedField) => (MONEY_FIELDS.includes(f.key) ? money(parseMoney(f.value)) : ["policy_start_date", "policy_end_date"].includes(f.key) ? fmtDate(f.value) : f.value);
function FieldsCard({ d, role }: { d: Detail; role: Role }) {
  const [edit, setEdit] = useState<ExtractedField | null>(null), fields = d.extraction!.fields;
  const can = !["quoted", "declined", "processing"].includes(d.status) && role !== "compliance", ok = fields.filter((f) => f.verified).length;
  return (
    <section id="details" className="card scroll-mt-36 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-card font-semibold">Extracted details</h2><span className="caption">{ok} of {fields.length} quotes confirmed in the source</span></div>
      <dl className="layout-facts">{fields.map((f) => (
        <Fragment key={f.key}>
          <dt className="pt-2.5 text-ink-3 sm:border-t sm:border-line">{FIELD_LABEL[f.key]}</dt>
          <dd className="group relative flex flex-wrap items-center gap-x-2.5 gap-y-1 border-line pb-2.5 pr-8 sm:border-t sm:pt-2.5">
            <span className={cn("font-medium", MONEY_FIELDS.includes(f.key) && "tabular-nums")}>{showField(f)}</span><SourceChip p={f} />
            {f.confidence < 0.75 && !f.correction && <Badge tone="warn">Low confidence</Badge>}
            {f.correction && <Badge tone="tier">Corrected by {f.correction.by}, was {f.correction.originalValue}</Badge>}
            {can && <Button variant="ghost" size="icon" className="absolute right-0 top-2 size-6 opacity-0 pointer-coarse:opacity-100 focus-visible:opacity-100 group-hover:opacity-100" aria-label={`Correct ${FIELD_LABEL[f.key]}`} onClick={() => setEdit(f)}><Pencil className="size-3" /></Button>}
          </dd>
        </Fragment>))}
      </dl>
      <Sheet open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title="Correct a value" description="The original value and its source stay on the record. Completeness and triage run again.">{edit && <CorrectForm id={d.id} f={edit} done={() => setEdit(null)} />}</Sheet>
    </section>
  );
}
function CorrectForm({ id, f, done }: { id: string; f: ExtractedField; done: () => void }) {
  const [value, setValue] = useState(f.value), [reason, setReason] = useState(""), { busy, run } = useAction();
  return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await run("fix", () => api(`/api/submissions/${id}/fields`, { method: "PATCH", json: { key: f.key, value, reason } }), "Corrected. The agents are checking the file again.")) done(); }}>
      <Field label={FIELD_LABEL[f.key]}><Input value={value} onChange={(e) => setValue(e.target.value)} required /></Field>
      <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} placeholder="Broker confirmed by phone" /></Field>
      <Button type="submit" variant="primary" loading={!!busy} disabled={value === f.value}>{busy ? "Saving" : "Save correction"}</Button>
    </form>
  );
}
const NUM: LocationField[] = ["building_value", "contents_value", "bi_value", "total_value"];
function Schedule({ d }: { d: Detail }) {
  const x = d.extraction!, cols = LOCATION_FIELDS.filter((k) => x.locations.some((l) => l.cells[k]));
  if (!x.locations.length) return null;
  return (
    <section id="schedule" className="card scroll-mt-36 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-card font-semibold">Schedule of values</h2><span className="caption tabular-nums">{x.locations.length} locations, {money(x.sov?.computedTotal)}. Select any figure to see its cell.</span></div>
      <div className="table-scroll-area rounded-item border border-line">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 z-10 bg-subtle"><tr>{cols.map((k) => <th key={k} scope="col" className={cn("caption whitespace-nowrap px-2.5 py-2", NUM.includes(k) && "text-right")}>{LOCATION_FIELD_LABEL[k]}</th>)}</tr></thead>
          <tbody>{x.locations.map((l) => <tr key={l.index} className="border-t border-line hover:bg-slate-50">{cols.map((k) => { const c = l.cells[k]; return <td key={k} className={cn("whitespace-nowrap px-1 py-1", NUM.includes(k) && "text-right")}>{c ? <SourceValue p={c} className={cn(c.value == null && "bg-warn-bg text-warn")}>{c.value == null ? "Missing" : NUM.includes(k) ? money(Number(c.value)) : k === "square_feet" ? Number(c.value).toLocaleString("en-US") : String(c.value)}</SourceValue> : null}</td>; })}</tr>)}</tbody>
          {x.sov?.statedTotal && <tfoot><tr className="border-t border-line-strong bg-subtle font-semibold"><td colSpan={Math.max(1, cols.length - 1)} className="px-2.5 py-2">Total on schedule</td><td className="px-1 py-1 text-right"><SourceValue p={x.sov.statedTotal}>{money(parseMoney(x.sov.statedTotal.value))}</SourceValue></td></tr></tfoot>}
        </table>
      </div>
    </section>
  );
}
function Claims({ d }: { d: Detail }) {
  const c = d.extraction!.claims;
  return (
    <section id="claims" className="card scroll-mt-36 p-5">
      <h2 className="mb-2 text-card font-semibold">Claims, last 5 years</h2>
      {!c.length ? <p className="text-ink-2">No claims reported.</p> : <ul className="divide-y divide-line">{c.map((k, i) => <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5"><span className="tabular-nums text-ink-2">{fmtDate(k.dateOfLoss)}</span><span className="flex-1 font-medium">{k.type}</span><Badge tone={/open/i.test(k.status) ? "warn" : "mute"}>{k.status}</Badge><span className="font-semibold tabular-nums">{money(k.incurred)}</span><SourceChip p={k} /></li>)}</ul>}
    </section>
  );
}
export function PastDecisions({ d }: { d: Detail }) {
  return <ul className="space-y-1.5">{d.decisions.map((x) => <li key={x.id} className="text-ink-2"><span className="font-semibold text-ink">{DECISION_LABEL[x.decision]}</span> by {x.decidedBy} ({ROLE_LABEL[x.decidedRole]}), {fmtStamp(x.createdAt)}{x.isOverride && <Badge tone="warn" className="ml-2">Override</Badge>}<span className="block">{x.rationale}</span></li>)}</ul>;
}
