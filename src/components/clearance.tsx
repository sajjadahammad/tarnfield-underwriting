"use client";
import { api, useAction } from "@/lib/client";
import type { Detail } from "@/lib/queries";
import type { ClearanceStatus, Role } from "@/lib/types";
import { fmtDate, fmtStamp } from "@/lib/utils";
import { Badge, type Tone } from "./ui/badge";
import { Button } from "./ui/button";
import { SkeletonText } from "./ui/skeleton";

export const CLEARANCE: Record<ClearanceStatus, [string, Tone]> = { clear: ["Clear", "ok"], existing_account: ["Existing account", "source"], competing_broker: ["Competing broker", "bad"] };
export function ClearanceCard({ d }: { d: Detail }) {
  const c = d.clearance;
  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-card font-semibold">Clearance</h2>{c && <Badge tone={CLEARANCE[c.status][1]}>{CLEARANCE[c.status][0]}</Badge>}</div>
      {!c ? (d.status === "processing" ? <SkeletonText lines={2} /> : <p className="text-ink-3">Not checked yet.</p>) : <>
        <p className="text-ink-2">{c.summary}</p>
        {c.status !== "clear" && <p className="mt-2 font-medium">{c.recommendedAction}</p>}
        <ul className="mt-3 space-y-1.5">
          {c.matchedSubmissions.map((m) => <li key={m.id} className="rounded-control bg-subtle px-3 py-2"><span className="cite">{m.id}</span><span className="block">{m.insuredName}, via {m.brokerFirm}</span><span className="caption">Received {fmtDate(m.receivedAt)}</span></li>)}
          {c.matchedAccounts.map((m) => <li key={m.id} className="rounded-control bg-subtle px-3 py-2"><span className="cite">{m.id}</span><span className="block">{m.name}, {m.state}</span><span className="caption">{m.status} account</span></li>)}
        </ul></>}
    </section>
  );
}
export function SyncCard({ d, role }: { d: Detail; role: Role }) {
  const { busy, run } = useAction(), decided = ["quoted", "declined", "referred"].includes(d.status);
  return (
    <section className="card p-4">
      <h2 className="mb-2 text-card font-semibold">Policy system</h2>
      <p className="text-ink-2">{d.policySystemId ? <>Record <span className="cite">{d.policySystemId}</span>{d.syncedAt ? `, verified figures sent ${fmtStamp(d.syncedAt)}.` : ", receipt only. Figures are not verified yet."}</> : "No record yet."}</p>
      <Button className="mt-3 w-full" dot variant={d.syncedAt ? "secondary" : "primary"} loading={!!busy} disabled={!d.extraction || d.status === "processing" || decided || role === "compliance"} onClick={() => void run("sync", () => api<{ policySystemId: string }>(`/api/submissions/${d.id}/sync`), (r) => `Synced to ${r.policySystemId}`)}>{busy ? "Syncing" : d.syncedAt ? "Sync again" : "Sync to Policy System"}</Button>
    </section>
  );
}
