import { DECISION_LABEL, STATUS_LABEL, TIER_LABEL, type Decision, type SubmissionStatus, type Tier } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "warn" | "bad" | "source" | "tier" | "mute" | "dark";
const TONE: Record<Tone, [string, string]> = {
  ok: ["bg-ok-bg text-ok", "bg-ok-dot"], warn: ["bg-warn-bg text-warn", "bg-warn-dot"], bad: ["bg-bad-bg text-bad", "bg-bad-dot"],
  source: ["bg-source-bg text-source", "bg-source-dot"], tier: ["bg-tier-bg text-tier", "bg-tier-dot"], mute: ["bg-subtle text-ink-2", "bg-slate-400"], dark: ["bg-ink text-white", "bg-white/70"],
};
export function Badge({ tone = "mute", dot = true, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-micro font-semibold", TONE[tone][0], className)}>{dot && <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", TONE[tone][1])} />}{children}</span>;
}
export const DECISION_TONE: Record<Decision, Tone> = { quote: "ok", refer: "warn", decline: "bad" };
export const DecisionBadge = ({ d }: { d: Decision }) => <Badge tone={DECISION_TONE[d]}>{DECISION_LABEL[d]}</Badge>;
const STATUS_TONE: Record<SubmissionStatus, Tone> = { received: "mute", processing: "source", failed: "bad", incomplete: "warn", awaiting_broker: "warn", assistant_review: "warn", ready: "ok", referred: "tier", quoted: "dark", declined: "dark" };
export const StatusBadge = ({ s }: { s: SubmissionStatus }) => <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge>;
export const TierBadge = ({ tier }: { tier: Tier }) => <Badge tone={tier === "underwriter" ? "mute" : "tier"}>{TIER_LABEL[tier]}</Badge>;
export function StartBadge({ days }: { days: number | null }) {
  if (days == null) return null;
  return <Badge tone={days <= 7 ? "bad" : days <= 14 ? "warn" : "mute"} dot={days <= 14}>{days < 0 ? "Start date passed" : days === 0 ? "Starts today" : `${days} day${days === 1 ? "" : "s"}`}</Badge>;
}
