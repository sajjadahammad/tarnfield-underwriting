"use client";
import { createColumnHelper, createSortedRowModel, rowSortingFeature, tableFeatures, useTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpRight, CalendarClock, CircleCheck, GitPullRequestArrow, Search, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useLive } from "@/lib/client";
import type { SubmissionRow } from "@/lib/queries";
import { CLOSED_STATUSES, moneyShort } from "@/lib/types";
import { cn, fmtDate } from "@/lib/utils";
import { CLEARANCE } from "./clearance";
import { Badge, DecisionBadge, StartBadge, StatusBadge, TierBadge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/fields";

const isOpen = (r: SubmissionRow) => !CLOSED_STATUSES.includes(r.status);
const isReady = (r: SubmissionRow) => r.status === "ready" && r.recommendation === "quote" && r.clearance !== "competing_broker";
const isUrgent = (r: SubmissionRow) => isOpen(r) && r.days != null && r.days <= 14;
/** Business we want to write comes first, then the nearest start date. */
const rank = (r: SubmissionRow) => (isReady(r) ? 0 : ["ready", "referred"].includes(r.status) ? 1 : isOpen(r) ? 2 : 3);

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() });
const h = createColumnHelper<typeof features, SubmissionRow>();
const by = (f: (r: SubmissionRow) => number) => (a: { original: SubmissionRow }, b: { original: SubmissionRow }) => f(a.original) - f(b.original);
const FIT = { quote: 0, refer: 1, decline: 2 };
const columns = h.columns([
  h.accessor("insuredName", { header: "Insured", sortFn: (a, b) => a.original.insuredName.localeCompare(b.original.insuredName), cell: ({ row: { original: r } }) => <div><Link href={`/submissions/${r.id}`} className="font-semibold hover:underline">{r.insuredName}</Link><p className="cite text-ink-3">{r.ref}</p></div> }),
  h.accessor("brokerFirm", { header: "Broker", sortFn: (a, b) => a.original.brokerFirm.localeCompare(b.original.brokerFirm), cell: ({ row: { original: r } }) => <div className="space-y-1"><p>{r.brokerFirm}</p>{r.clearance && r.clearance !== "clear" && <Badge tone={CLEARANCE[r.clearance][1]}>{CLEARANCE[r.clearance][0]}</Badge>}</div> }),
  h.accessor("policyStartDate", { header: "Policy start", sortFn: by((r) => r.days ?? 9999), cell: ({ row: { original: r } }) => <div className="space-y-1"><p className="whitespace-nowrap font-medium tabular-nums">{fmtDate(r.policyStartDate)}</p>{isOpen(r) && <StartBadge days={r.days} />}</div> }),
  h.accessor("tiv", { header: "TIV and authority", sortFn: by((r) => r.tiv ?? 0), cell: ({ row: { original: r } }) => <div className="space-y-1"><p className="font-semibold tabular-nums">{moneyShort(r.tiv)}</p>{r.authority && <TierBadge tier={r.authority} />}</div> }),
  h.accessor("recommendation", { header: "Appetite fit", sortFn: by((r) => (r.recommendation ? FIT[r.recommendation] : 3)), cell: ({ row: { original: r } }) => (r.recommendation ? <DecisionBadge d={r.recommendation} /> : <span className="text-ink-3">—</span>) }),
  h.accessor("missing", { header: "Completeness", sortFn: by((r) => r.missing ?? 99), cell: ({ row: { original: r } }) => <div className="flex flex-col items-start gap-1">{r.missing == null ? <span className="text-ink-3">—</span> : r.missing ? <Badge tone="warn">{r.missing} missing</Badge> : <span className="text-ink-2">Complete</span>}{r.discrepancies > 0 && <Badge tone="bad">Figures disagree</Badge>}</div> }),
  h.accessor("status", { header: "Status", sortFn: by(rank), cell: ({ row: { original: r } }) => <div className="space-y-1"><StatusBadge s={r.status} />{r.underwriter && <p className="caption">{r.underwriter}</p>}</div> }),
]);

export function Queue({ rows, prep, userId, initialView }: { rows: SubmissionRow[]; prep: { seconds: number | null; runs: number }; userId: string; initialView: string }) {
  const [view, setView] = useState(initialView), [q, setQ] = useState(""), router = useRouter();
  const views: [string, string, (r: SubmissionRow) => boolean][] = [["open", "All open", isOpen], ["ready", "Ready, in appetite", isReady], ["mine", "Assigned to me", (r) => isOpen(r) && r.assignedTo === userId], ["urgent", "Urgent", isUrgent], ["referrals", "Referrals", (r) => r.status === "referred" || (r.status === "ready" && r.recommendation === "refer")], ["closed", "Decided", (r) => !isOpen(r)]];
  const active = views.find((v) => v[0] === view) ?? views[0];
  const data = useMemo(() => rows.filter(active[2]).filter((r) => `${r.insuredName} ${r.brokerFirm} ${r.ref}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => rank(a) - rank(b) || (a.days ?? 9999) - (b.days ?? 9999)), [rows, active[0], q]); // eslint-disable-line react-hooks/exhaustive-deps
  const table = useTable({ features, columns, data });
  useLive(rows.some((r) => r.status === "processing"));
  const ready = rows.filter(isReady), urgent = rows.filter(isUrgent), referrals = rows.filter(views[4][2]);
  const tiles = [
    { id: "ready", icon: CircleCheck, tone: "bg-ok-bg text-ok", title: "Ready, in appetite", value: String(ready.length), note: `${moneyShort(ready.reduce((n, r) => n + (r.tiv ?? 0), 0))} insured value to quote` },
    { id: "urgent", icon: CalendarClock, tone: "bg-bad-bg text-bad", title: "Urgent start dates", value: String(urgent.length), note: "Open files starting within 14 days" },
    { id: null, icon: Timer, tone: "bg-source-bg text-source", title: "Average prep time", value: prep.seconds == null ? "—" : prep.seconds < 90 ? `${Math.max(1, Math.round(prep.seconds))} s` : `${(prep.seconds / 60).toFixed(1)} min`, note: `Agent time over ${prep.runs} run${prep.runs === 1 ? "" : "s"}. Keying averaged 45 min.` },
    { id: "referrals", icon: GitPullRequestArrow, tone: "bg-warn-bg text-warn", title: "Pending referrals", value: String(referrals.length), note: "Guide exceptions or above authority" },
  ];
  return (
    <div className="space-y-4">
      <h1 className="display text-title-lg">Underwriting Queue</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{tiles.map((t) => (
        <section key={t.title} className="card p-4">
          <div className="flex items-center justify-between"><div className="flex items-center gap-2.5"><span className={cn("flex size-9 items-center justify-center rounded-full", t.tone)}><t.icon className="size-4" /></span><h2 className="font-semibold">{t.title}</h2></div>{t.id && <Button size="icon" className="rounded-full" aria-label={`Show ${t.title}`} onClick={() => setView(t.id!)}><ArrowUpRight className="size-3.5" /></Button>}</div>
          <p className="mt-3 text-kpi font-semibold tracking-tight tabular-nums">{t.value}</p><p className="mt-1 text-xs text-ink-3">{t.note}</p>
        </section>))}
      </div>
      <section className="glass p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Filter" className="flex flex-wrap gap-1">{views.map(([id, l, fn]) => <button key={id} type="button" aria-pressed={active[0] === id} onClick={() => setView(id)} className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", active[0] === id ? "bg-ink text-white" : "bg-white/70 text-ink-2 hover:bg-white")}>{l} <span className="tabular-nums opacity-70">{rows.filter(fn).length}</span></button>)}</div>
          <div className="relative w-full sm:w-64"><Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 size-4 text-ink-3" /><Input type="search" aria-label="Search" placeholder="Insured, broker or reference" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="border-b border-line">{table.getFlatHeaders().map((x) => { const dir = x.column.getIsSorted(); return <th key={x.id} scope="col" aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined} className="px-3 py-2.5"><button type="button" onClick={x.column.getToggleSortingHandler()} className="caption inline-flex items-center gap-1 whitespace-nowrap hover:text-ink"><table.FlexRender header={x} />{dir === "asc" ? <ArrowUp className="size-3" /> : dir === "desc" ? <ArrowDown className="size-3" /> : null}</button></th>; })}</tr></thead>
            <tbody>{table.getRowModel().rows.map((row) => <tr key={row.id} onClick={(e) => { if (!(e.target as HTMLElement).closest("a")) router.push(`/submissions/${row.original.id}`); }} className="cursor-pointer border-b border-line align-top last:border-0 hover:bg-slate-50">{row.getAllCells().map((c) => <td key={c.id} className="px-3 py-3"><table.FlexRender cell={c} /></td>)}</tr>)}</tbody>
          </table>
          {!data.length && <p className="px-4 py-10 text-center text-ink-3">{q ? "No submission matches your search." : "Nothing in this view."}</p>}
        </div>
      </section>
    </div>
  );
}
