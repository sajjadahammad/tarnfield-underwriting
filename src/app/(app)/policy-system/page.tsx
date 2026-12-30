import type { Metadata } from "next";
import { Badge, type Tone } from "@/components/ui/badge";
import { HttpPolicyClient, type PolicyAccount, type PolicySubmission } from "@/lib/policy/client";
import { moneyShort } from "@/lib/types";
import { pageUser } from "@/lib/server-utils";
import { fmtDate } from "@/lib/utils";
export const metadata: Metadata = { title: "Policy System" };

const TONE: Record<string, Tone> = { registered: "mute", verified: "ok", quoted: "dark", declined: "dark", referred: "tier", Active: "ok", Lapsed: "warn", Cancelled: "bad" };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export default async function Page() {
  await pageUser("/policy-system");
  let accounts: PolicyAccount[] = [], subs: PolicySubmission[] = [], error = false;
  // Read through the API, exactly as the agents do.
  try { const c = new HttpPolicyClient(); [accounts, subs] = await Promise.all([c.searchAccounts({ name: "" }), c.searchSubmissions({ name: "" })]); } catch (e) { console.error(e); error = true; }
  return (
    <div className="space-y-4">
      <header><h1 className="display text-title-lg">Policy System</h1><p className="mt-1 max-w-prose text-ink-2">A stand-in for Tarnfield&apos;s system of record. This page and the clearance agent both read it through the REST API.</p></header>
      {error && <p role="alert" className="rounded-item bg-bad-bg px-4 py-3 text-bad">The policy system API did not respond. Reload to try again.</p>}
      <Ledger title="Submissions" api="GET /api/policy-system/submissions" head={["Record", "Our reference", "Insured", "State", "Broker", "Effective", "TIV", "Status"]} rows={subs.map((s) => [<Id key="i" v={s.id} />, <Id key="r" v={s.externalRef} />, s.insuredName, s.state, s.brokerFirm, fmtDate(s.effectiveDate), moneyShort(s.tiv), <Badge key="b" tone={TONE[s.status]}>{cap(s.status)}</Badge>])} />
      <Ledger title="Accounts" api="GET /api/policy-system/accounts" head={["Account", "Policy", "Insured", "State", "Broker", "Effective", "Status"]} rows={accounts.map((a) => [<Id key="i" v={a.id} />, <Id key="p" v={a.policyNumber ?? "—"} />, a.name, a.state, a.brokerFirm, fmtDate(a.effectiveDate), <Badge key="b" tone={TONE[a.status]}>{a.status}</Badge>])} />
    </div>
  );
}
const Id = ({ v }: { v: string }) => <span className="cite whitespace-nowrap">{v}</span>;
function Ledger({ title, api, head, rows }: { title: string; api: string; head: string[]; rows: React.ReactNode[][] }) {
  return (
    <section className="glass p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 className="display text-title-sm">{title}</h2><code className="cite text-ink-3">{api}</code></div>
      <div className="card overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-line">{head.map((h) => <th key={h} scope="col" className="caption whitespace-nowrap px-3 py-2.5">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className="px-3 py-2.5 tabular-nums">{c}</td>)}</tr>)}</tbody></table>{!rows.length && <p className="px-4 py-8 text-center text-ink-3">No records.</p>}</div>
    </section>
  );
}
