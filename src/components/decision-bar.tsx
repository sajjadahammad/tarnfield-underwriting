"use client";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight } from "lucide-react";
import { checkDecision, LEVEL } from "@/lib/authority";
import { api, useAction } from "@/lib/client";
import type { Detail } from "@/lib/queries";
import { DECISION_LABEL, DECISIONS, moneyShort, OVERRIDE_CATEGORIES, ROLE_LABEL, TIER_LABEL, type Decision, type Role } from "@/lib/types";
import { Button } from "./ui/button";
import { Select, Textarea } from "./ui/fields";
import { PastDecisions } from "./workbench";

export function DecisionBar({ d, role, next }: { d: Detail; role: Role; next: { id: string; name: string } | null }) {
  const [choice, setChoice] = useState<Decision | null>(null), [rationale, setRationale] = useState(""), [category, setCategory] = useState(""), { busy, run } = useAction();
  const t = d.triage;
  const closed = d.status === "quoted" || d.status === "declined";
  // Assistants and compliance never decide, so an undecided file has nothing for them here.
  if (!t || (!LEVEL[role] && !d.decisions.length)) return null;
  const check = (x: Decision) => checkDecision(role, x, { status: d.status, recommendation: t.recommendation, requiredAuthority: t.requiredAuthority, complete: d.completeness?.complete ?? false });
  const checks = DECISIONS.map((x) => ({ x, c: check(x) })), chosen = choice ? check(choice) : null;
  // One shared reason when nothing is allowed; otherwise the reason Quote is blocked.
  const blocked = checks.every(({ c }) => !c.allowed) ? checks[0].c.reason : !checks[0].c.allowed ? checks[0].c.reason : null;
  const name = (x: Decision) => (x === "refer" && LEVEL[t.requiredAuthority]! > (LEVEL[role] ?? 0) ? `Refer to ${TIER_LABEL[t.requiredAuthority]}` : DECISION_LABEL[x]), none = checks.every(({ c }) => !c.allowed);
  async function submit() {
    const r = await run("decide", () => api<{ recordId: string; policySync: string }>(`/api/submissions/${d.id}/decision`, { json: { decision: choice, rationale, overrideCategory: chosen?.isOverride ? category : null } }), "Decision recorded");
    if (r?.policySync === "failed") toast.warning("The decision is saved, but the policy system did not respond.");
  }
  return (
    <section aria-label="Decision" className="sticky bottom-3 z-20 scroll-mt-36 rounded-card border border-line-strong bg-white p-4 shadow-lg">
      {d.decisions.length > 0 && <div className={closed ? "" : "mb-3 border-b border-line pb-3"}><PastDecisions d={d} />{closed && <div className="mt-3 flex flex-wrap items-center gap-2">{next && <Button asChild variant="primary" size="sm"><Link href={`/submissions/${next.id}`}>Next for you: {next.name}<ArrowRight className="size-3.5" /></Link></Button>}<Button asChild size="sm"><Link href={`/governance?tab=audit&record=${d.decisions[0].id}`}>Open the audit record</Link></Button></div>}</div>}
      {!closed && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-semibold tabular-nums">TIV {moneyShort(d.tiv)}. Requires {TIER_LABEL[t.requiredAuthority]}.</p><p className="text-xs text-ink-2">{blocked ?? `You are deciding as ${ROLE_LABEL[role]}.`}</p></div>
          {!none && <div role="group" aria-label="Your decision" className="flex flex-wrap gap-2">{checks.map(({ x, c }) => <Button key={x} aria-pressed={choice === x} variant={choice === x ? "primary" : "secondary"} disabled={!c.allowed || !!busy} onClick={() => setChoice(choice === x ? null : x)}>{name(x)}</Button>)}</div>}
        </div>
        {choice && chosen && <div className="mt-3 space-y-3 border-t border-line pt-3">
          {chosen.isOverride && <div className="rounded-control bg-warn-bg p-3 text-warn"><label className="font-semibold" htmlFor="override">You disagree with the agents, who recommend {DECISION_LABEL[t.recommendation].toLowerCase()}. Why?</label><Select id="override" className="mt-2" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Choose a category</option>{OVERRIDE_CATEGORIES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select></div>}
          <Textarea rows={3} aria-label="Rationale" autoFocus placeholder={chosen.resolvesReferral ? "Say why the exception is, or is not, acceptable" : "Write your reason. It goes on the audit record."} value={rationale} onChange={(e) => setRationale(e.target.value)} />
          <div className="flex items-center justify-between gap-3"><p className="caption">{rationale.trim().length < 15 ? "At least 15 characters." : "This cannot be changed after you record it."}</p><Button variant="primary" loading={!!busy} disabled={rationale.trim().length < 15 || (chosen.isOverride && !category)} onClick={() => void submit()}>{busy ? "Recording" : `Record ${DECISION_LABEL[choice].toLowerCase()}`}</Button></div>
        </div>}</>}
    </section>
  );
}
