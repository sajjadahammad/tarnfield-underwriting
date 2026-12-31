"use client";
import { Check, Dices, Download, FileText, Printer, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AGENT_LABEL, type AgentName } from "@/lib/agents/prompts";
import { api, useAction, useLive } from "@/lib/client";
import type { GovernanceData, SubmissionRow } from "@/lib/queries";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { cn, fmtDate, fmtStamp } from "@/lib/utils";
import { eventLabel } from "@/lib/workflow";
import { AuditPacket } from "./audit-packet";
import { Badge, StatusBadge, type Tone } from "./ui/badge";
import { Button } from "./ui/button";
import { Textarea } from "./ui/fields";
import { LinkSpinner, Spinner } from "./ui/spinner";

const TABS = [["audit", "Random file audit"], ["evals", "Agent evals"], ["changes", "Change approvals"]] as const;
type P = { g: GovernanceData; rows: SubmissionRow[]; role: Role; tab: string; record?: string; submission?: string };
export function Governance(p: P) {
  const tab = TABS.some(([t]) => t === p.tab) ? p.tab : "audit";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="display text-title-lg">Audit &amp; Evals</h1><nav aria-label="Sections" className="flex flex-wrap gap-1">{TABS.map(([t, l]) => <Link key={t} href={`/governance?tab=${t}`} aria-current={t === tab ? "page" : undefined} className={cn("relative rounded-control px-4 py-1.5 text-xs font-medium", t === tab ? "bg-slate-200 text-ink" : "text-ink-2 hover:text-ink")}>{l}<LinkSpinner className="absolute right-1 top-2 size-3" /></Link>)}</nav></div>
      {tab === "audit" ? <Audit {...p} /> : tab === "evals" ? <Evals {...p} /> : <Changes {...p} />}
    </div>
  );
}
function Audit({ g, rows, record, submission }: P) {
  const router = useRouter(), [pending, start] = useTransition(), [opening, setOpening] = useState<string | null>(null);
  const go = (next: string) => { setOpening(next); start(() => router.push(`/governance?tab=audit&submission=${next}`, { scroll: false })); };
  const rec = record ? g.records.find((r) => r.id === record) : g.records.find((r) => r.submissionId === submission) ?? (submission ? undefined : g.records[0]);
  const id = rec?.submissionId ?? submission ?? rows[0]?.id, row = rows.find((r) => r.id === id), mine = g.records.filter((r) => r.submissionId === id), events = g.events.filter((e) => e.submissionId === id);
  function random() { const pool = g.records.length ? [...new Set(g.records.map((r) => r.submissionId))] : rows.map((r) => r.id), other = pool.filter((x) => x !== id), from = other.length ? other : pool; if (from.length) go(from[Math.floor(Math.random() * from.length)]); }
  return (
    <div className="layout-split">
      <aside className="card overflow-hidden">
        <div className="border-b border-line p-3"><Button variant="secondary" className="w-full" loading={pending} onClick={random}>{!pending && <Dices className="size-4" />}Pick a random file</Button></div>
        <ul className="divide-y divide-line">{rows.map((r) => { const n = g.records.filter((x) => x.submissionId === r.id).length; return <li key={r.id}><button type="button" aria-pressed={r.id === id} onClick={() => go(r.id)} className={cn("w-full px-4 py-2.5 text-left -outline-offset-2", r.id === id ? "bg-slate-100" : "hover:bg-subtle")}><span className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{r.insuredName}</span>{pending && opening === r.id && <Spinner className="text-ink-3" />}</span><span className="caption">{r.ref}. {n ? `${n} decision record${n > 1 ? "s" : ""}` : "No decision yet"}</span></button></li>; })}</ul>
      </aside>
      <div aria-busy={pending} className={cn("min-w-0 space-y-4 transition-opacity", pending && "opacity-60")}>
        <section className="card p-5 sm:p-6">
          {rec ? <><div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div className="flex flex-wrap gap-1">{mine.map((r) => <Link key={r.id} scroll={false} href={`/governance?tab=audit&record=${r.id}`} className={cn("rounded-control px-2.5 py-1 text-xs font-medium", r.id === rec.id ? "bg-slate-200 text-ink" : "text-ink-2 hover:text-ink")}>Record {r.seq}</Link>)}</div>
            <div className="flex gap-2"><Button asChild size="sm"><a href={`/api/audit/${rec.id}`} download><Download className="size-3.5" />JSON</a></Button><Button asChild size="sm"><Link href={`/audit/${rec.id}`} target="_blank"><Printer className="size-3.5" />Print packet</Link></Button></div></div>
            <AuditPacket key={rec.id} r={rec} /></>
            : row ? <div className="py-6 text-center"><h2 className="display text-title">{row.insuredName}</h2><p className="mb-3 mt-1 text-ink-2">A snapshot is taken when a person decides. This file is still open.</p><StatusBadge s={row.status} /></div> : <p className="text-ink-3">There are no submissions.</p>}
        </section>
        {events.length > 0 && <section className="card p-5"><h2 className="mb-2 text-card font-semibold">Activity log</h2><ol className="divide-y divide-line">{events.map((e) => <li key={e.id} className="flex flex-wrap gap-x-4 py-2"><time className="cite w-44 text-ink-3">{fmtStamp(e.createdAt)}</time><span title={e.action} className="font-medium">{eventLabel(e.action)}</span><span className="ml-auto text-ink-2">{e.actor}</span></li>)}</ol></section>}
      </div>
    </div>
  );
}
const pct = (n: number) => `${Math.round(n * 100)}%`;
function Evals({ g, role }: P) {
  const { busy, run } = useAction(), last = g.runs[0], running = last?.status === "running", can = ["compliance", "cuo"].includes(role);
  useLive(running, 2500);
  const ok = g.results.filter((r) => !r.error), mean = (f: (r: (typeof ok)[number]) => number) => (ok.length ? pct(ok.reduce((n, r) => n + f(r), 0) / ok.length) : "—");
  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4"><p className="max-w-prose text-ink-2">Runs the live agents, with the active prompts and guide, on {g.cases.length} submissions whose correct answers are known. A case passes only when every check passes.</p>
          <div className="text-right"><Button variant="primary" loading={!!busy || running} disabled={!can} onClick={() => void run("evals", () => api("/api/evals/run"), "Evaluation started")}>{running ? `Running, ${last.done} of ${last.total}` : "Run Evals"}</Button>{!can && <p className="caption mt-1.5">Compliance and the CUO can run evals.</p>}</div></div>
        {last && <dl className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">{[["Cases passed", `${last.passed} of ${last.total}`], ["Extraction accuracy", mean((r) => r.extractionAccuracy)], ["Sources verified", mean((r) => r.provenanceRate)], ["Model", last.modelId], ["Guide", last.guideVersion]].map(([k, v]) => <div key={k}><dt className="caption">{k}</dt><dd className="mt-1 break-words text-card font-semibold tabular-nums">{v}</dd></div>)}</dl>}
      </section>
      <section className="card overflow-hidden">
        {g.cases.map((c) => { const r = g.results.find((x) => x.caseId === c.id), bad = r?.checks.filter((k) => !k.pass) ?? []; return (
          <details key={c.id} className="border-b border-line last:border-0"><summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50"><span className="cite w-12 text-ink-3">{c.id}</span><span className="flex-1 font-medium">{c.name}</span>{r && !r.error && <span className="text-ink-3 tabular-nums">{r.checks.length - bad.length} of {r.checks.length} checks, {(r.latencyMs / 1000).toFixed(0)} s</span>}{r ? <Badge tone={r.pass ? "ok" : "bad"}>{r.error ? "Error" : r.pass ? "Pass" : "Fail"}</Badge> : running && c.id === g.cases.find((k) => !g.results.some((y) => y.caseId === k.id))?.id ? <Badge tone="source"><Spinner className="size-3" />Running</Badge> : <Badge>{running ? "Waiting" : "Not run"}</Badge>}</summary>
            <div className="overflow-x-auto bg-subtle px-4 py-3">{r?.error ? <p className="text-bad">{r.error}</p> : !r ? <p className="text-ink-3">No result yet.</p> : <table className="w-full text-left text-xs"><thead><tr>{["Check", "Expected", "Agents returned", "Result"].map((h) => <th key={h} scope="col" className="caption py-1.5 pr-4">{h}</th>)}</tr></thead><tbody>{r.checks.map((k) => <tr key={k.name} className={cn("border-t border-line", !k.pass && "text-bad")}><td className="py-1.5 pr-4 font-medium">{k.name}</td><td className="py-1.5 pr-4">{k.expected}</td><td className="py-1.5 pr-4">{k.actual}</td><td className="py-1.5">{k.pass ? <Check aria-label="Pass" className="size-3.5 text-ok" /> : <X aria-label="Fail" className="size-3.5" />}</td></tr>)}</tbody></table>}</div>
          </details>); })}
      </section>
      {g.runs.length > 1 && <section className="card p-5"><h2 className="mb-2 text-card font-semibold">Earlier runs</h2><ul className="divide-y divide-line">{g.runs.slice(1).map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span className="tabular-nums">{fmtStamp(r.startedAt)}, {r.triggeredBy}</span><span className="cite text-ink-3">{r.modelId} · guide {r.guideVersion}</span><span className="font-semibold tabular-nums">{r.passed} of {r.total}</span></li>)}</ul></section>}
    </div>
  );
}
const VT: Record<string, [string, Tone]> = { active: ["Approved & Active", "ok"], scheduled: ["Approved, not started", "source"], draft: ["Draft", "warn"], retired: ["Retired", "mute"], rejected: ["Rejected", "bad"] };
function Changes({ g, role }: P) {
  const drafts = [...g.guides.filter((x) => x.status === "draft").map((x) => ({ kind: "guide" as const, id: x.version, name: `Appetite Guide ${x.version}`, ...x, body: null as string | null })), ...g.prompts.filter((x) => x.status === "draft").map((x) => ({ kind: "prompt" as const, name: `${AGENT_LABEL[x.agent as AgentName]} prompt ${x.version}`, ...x, pdfPath: null as string | null }))];
  return (
    <div className="space-y-4">
      {drafts.length > 0 && <section><h2 className="display mb-3 text-title-sm">Waiting for approval</h2><div className="grid gap-3 lg:grid-cols-2">{drafts.map((d) => <Draft key={d.name} d={d} role={role} runs={g.runs} />)}</div></section>}
      <Versions title="Appetite Guide" rows={g.guides.map((x) => ({ key: x.version, name: `${x.version}, effective ${fmtDate(x.effectiveDate)}`, ...x, extra: x.pdfPath ? <a className="inline-flex items-center gap-1 underline" href={x.pdfPath} target="_blank" rel="noreferrer"><FileText className="size-3.5" />22-page PDF</a> : null }))} />
      <Versions title="Agent prompts" rows={g.prompts.map((x) => ({ key: x.id, name: `${AGENT_LABEL[x.agent as AgentName]} ${x.version}`, ...x, extra: <PromptText body={x.body} /> }))} />
      <section className="card p-5"><h2 className="mb-2 text-card font-semibold">Sign-off history</h2><ol className="divide-y divide-line">{g.approvals.map((a) => <li key={a.id} className="py-2.5"><div className="flex flex-wrap items-center gap-2"><Badge tone={a.action === "approved" ? "ok" : "bad"}>{a.action === "approved" ? "Approved" : "Rejected"}</Badge><span className="cite">{a.targetId}</span>{a.replaced && <span className="text-ink-3">replaced {a.replaced}</span>}<span className="ml-auto text-ink-2">{a.approver}, {ROLE_LABEL[a.role as Role]}, {fmtDate(a.createdAt)}</span></div><p className="mt-1 text-ink-2">{a.note}</p></li>)}</ol></section>
    </div>
  );
}
const PromptText = ({ body }: { body: string }) => <details><summary className="cursor-pointer underline">Read prompt</summary><pre className="table-scroll-area mt-2 max-w-3xl whitespace-pre-wrap rounded-control bg-subtle p-3 font-mono text-micro text-ink-2">{body}</pre></details>;
function Draft({ d, role, runs }: { d: { kind: "guide" | "prompt"; id: string; name: string; changeSummary: string; author: string; createdAt: string; pdfPath: string | null; body: string | null }; role: Role; runs: GovernanceData["runs"] }) {
  const [note, setNote] = useState(""), { busy, run } = useAction(), can = ["compliance", "cuo"].includes(role), last = runs.find((r) => r.status === "completed");
  const act = (action: "approve" | "reject") => void run(action, () => api<{ startsOn: string | null }>("/api/governance/approvals", { json: { kind: d.kind, targetId: d.id, action, note } }), (r) => (action === "reject" ? `${d.name} rejected` : r.startsOn ? `${d.name} approved. It starts on ${fmtDate(r.startsOn)}` : `${d.name} is now active`));
  return (
    <article className="card p-4"><div className="flex items-center justify-between gap-2"><h3 className="text-card font-semibold">{d.name}</h3><Badge tone="warn">Draft</Badge></div><p className="mt-1 text-ink-2">{d.changeSummary}</p><p className="caption mt-1">By {d.author}, {fmtDate(d.createdAt)}. {last ? `Latest eval of the active version: ${last.passed} of ${last.total} passed.` : "No eval has been run yet."}</p>
      <div className="mt-2 text-ink-2">{d.pdfPath && <a className="underline" href={d.pdfPath} target="_blank" rel="noreferrer">Read the draft guide</a>}{d.body && <PromptText body={d.body} />}</div>
      <Textarea className="mt-3" rows={2} aria-label={`Approval note for ${d.name}`} placeholder="Why this change is safe to use" value={note} onChange={(e) => setNote(e.target.value)} disabled={!can} />
      <div className="mt-2 flex items-center justify-end gap-2">{!can && <p className="caption mr-auto">Compliance or the CUO approves changes.</p>}<Button size="sm" loading={busy === "reject"} disabled={!can || !!busy || note.trim().length < 10} onClick={() => act("reject")}>Reject</Button><Button size="sm" variant="primary" loading={busy === "approve"} disabled={!can || !!busy || note.trim().length < 10} onClick={() => act("approve")}>Approve</Button></div></article>
  );
}
function Versions({ title, rows }: { title: string; rows: { key: string; name: string; status: string; changeSummary: string; author: string; createdAt: string; extra: React.ReactNode }[] }) {
  return <section className="card p-5"><h2 className="mb-2 text-card font-semibold">{title}</h2><ul className="divide-y divide-line">{rows.map((r) => <li key={r.key} className="grid gap-x-4 gap-y-1 py-2.5 md:grid-cols-4"><span className="font-medium">{r.name}</span><span className="text-ink-2 md:col-span-2">{r.changeSummary}<span className="caption block">{r.author}, {fmtDate(r.createdAt)}</span>{r.extra}</span><span className="md:text-right"><Badge tone={VT[r.status][1]}>{VT[r.status][0]}</Badge></span></li>)}</ul></section>;
}
