"use client";
import { ArrowRight, Paperclip } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useLive } from "@/lib/client";
import type { Detail, SubmissionRow } from "@/lib/queries";
import { money, type Role } from "@/lib/types";
import { cn, fmtDate } from "@/lib/utils";
import { ClearanceCard, SyncCard } from "./clearance";
import { EmailThread } from "./email-thread";
import { PipelineStrip } from "./pipeline-strip";
import { Badge, DecisionBadge, StartBadge, StatusBadge, TierBadge } from "./ui/badge";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { LinkSpinner } from "./ui/spinner";

const FILTERS: [string, (r: SubmissionRow) => boolean][] = [["All", () => true], ["Incomplete", (r) => ["incomplete", "awaiting_broker"].includes(r.status)], ["Pending approval", (r) => r.pendingDraft]];
export function Inbox({ rows, detail: d, role }: { rows: SubmissionRow[]; detail: Detail | null; role: Role }) {
  const [f, setF] = useState(0), shown = rows.filter(FILTERS[f][1]);
  useLive(rows.some((r) => r.status === "processing"));
  // While the agents read, a value that is not known yet is on its way rather than absent.
  const none = d?.status === "processing" ? <Skeleton className="h-3.5 w-16" /> : "—";
  return (
    <div className="layout-inbox">
      <aside aria-label="Submissions" className="glass flex max-h-96 min-h-0 flex-col p-4 xl:max-h-none">
        <h1 className="display mb-3 text-title">Inbox</h1>
        <div role="group" aria-label="Filter" className="mb-3 flex flex-wrap gap-1">{FILTERS.map(([l, fn], i) => <button key={l} type="button" aria-pressed={f === i} onClick={() => setF(i)} className={cn("rounded-full px-2.5 py-1 text-micro font-semibold", f === i ? "bg-ink text-white" : "bg-white/70 text-ink-2 hover:bg-white")}>{l} <span className="tabular-nums opacity-70">{rows.filter(fn).length}</span></button>)}</div>
        <ul className="pane-scroll -mx-1 min-h-0 flex-1 space-y-2 px-1 pb-1">
          {shown.map((r) => (
            <li key={r.id}><Link href={`/inbox?id=${r.id}`} aria-current={r.id === d?.id ? "true" : undefined} scroll={false} className={cn("block rounded-item border bg-white p-3 transition-colors", r.id === d?.id ? "border-ink" : "border-line hover:border-line-strong")}>
              <span className="flex items-center justify-between gap-2"><span className="truncate font-semibold">{r.insuredName}</span><LinkSpinner className="text-ink-3" /></span><span className="block truncate text-xs text-ink-2">{r.brokerFirm}</span>
              <span className="mt-2 flex items-center justify-between gap-2"><StatusBadge s={r.status} /><span className="caption whitespace-nowrap tabular-nums">{r.policyStartDate ? <><span className="sr-only">Policy starts </span>{fmtDate(r.policyStartDate)}</> : `Received ${fmtDate(r.receivedAt)}`}</span></span>
            </Link></li>
          ))}
          {!shown.length && <li className="px-1 py-6 text-center text-ink-3">Nothing here.</li>}
        </ul>
      </aside>
      {!d ? <section className="glass p-10 text-center text-ink-2 xl:col-span-2">{rows.length ? "Choose a submission." : "The inbox is empty. Use New Submission to send the first one."}</section> : <>
        <section aria-label={d.insuredName} className="glass pane-scroll min-w-0 space-y-4 p-4 sm:p-5">
          <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="cite text-ink-3">{d.ref}</p><h2 className="display text-title">{d.insuredName}</h2><p className="mt-1 flex items-center gap-1.5 text-ink-2">{d.brokerFirm}<Paperclip className="ml-2 size-3.5" />{d.documents.filter((x) => x.parsed.kind !== "email").length} files</p></div><StatusBadge s={d.status} /></header>
          <PipelineStrip d={d} />
          <EmailThread d={d} role={role} />
        </section>
        <aside aria-label="Summary" className="glass pane-scroll space-y-3 p-4">
          <section className="card p-4">
            <h2 className="mb-3 text-card font-semibold">Summary</h2>
            <dl className="space-y-2.5">
              <Row k="Policy start"><span className="tabular-nums">{fmtDate(d.policyStartDate)}</span> <StartBadge days={d.days} /></Row>
              <Row k="TIV"><span className="tabular-nums">{d.tiv == null ? none : money(d.tiv)}</span></Row>
              <Row k="Locations"><span className="tabular-nums">{d.extraction?.locations.length ?? none}</span></Row>
              <Row k="Claims, 5 years"><span className="tabular-nums">{d.extraction?.claims.length ?? none}</span></Row>
              <Row k="Recommendation">{d.triage ? <DecisionBadge d={d.triage.recommendation} /> : none}</Row>
              <Row k="Authority">{d.authorityTier ? <TierBadge tier={d.authorityTier} /> : none}</Row>
              <Row k="Assigned to">{d.underwriter ?? none}</Row>
            </dl>
            {!!d.completeness?.missing.length && <div className="mt-4 rounded-control bg-warn-bg px-3 py-2.5 text-warn"><p className="font-semibold">Missing information</p><ul className="mt-1 list-disc pl-4">{d.completeness.missing.map((m) => <li key={m.id}>{m.detail}</li>)}</ul></div>}
            {!!d.extraction?.discrepancies.length && <div className="mt-3 space-y-1">{d.extraction.discrepancies.map((x) => <Badge key={x.id} tone="bad" className="whitespace-normal">{x.title}</Badge>)}</div>}
          </section>
          <ClearanceCard d={d} /><SyncCard d={d} role={role} />
          <Button asChild className="w-full"><Link href={`/submissions/${d.id}`}>Open Full Workbench<ArrowRight className="size-3.5" /><LinkSpinner /></Link></Button>
        </aside></>}
    </div>
  );
}
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => <div className="flex items-center justify-between gap-3"><dt className="text-ink-3">{k}</dt><dd className="text-right font-medium">{children}</dd></div>;
