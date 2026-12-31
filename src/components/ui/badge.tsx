import { DECISION_LABEL, STATUS_LABEL, TIER_LABEL, type Decision, type SubmissionStatus, type Tier } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "warn" | "bad" | "source" | "tier" | "mute" | "dark";
const TONE: Record<Tone, string> = {
  ok: "bg-ok-bg text-ok", warn: "bg-warn-bg text-warn", bad: "bg-bad-bg text-bad", source: "bg-source-bg text-source", tier: "bg-tier-bg text-tier", mute: "bg-slate-100 text-ink-2", dark: "bg-slate-200 text-ink",
};
export function Badge({ tone = "mute", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm px-1.5 py-0.5 text-micro font-medium", TONE[tone], className)}>{children}</span>;
}
export const DECISION_TONE: Record<Decision, Tone> = { quote: "ok", refer: "warn", decline: "bad" };
export const DecisionBadge = ({ d }: { d: Decision }) => <Badge tone={DECISION_TONE[d]}>{DECISION_LABEL[d]}</Badge>;
const STATUS_TONE: Record<SubmissionStatus, Tone> = { received: "mute", processing: "source", failed: "bad", incomplete: "warn", awaiting_broker: "warn", assistant_review: "warn", ready: "ok", referred: "tier", quoted: "dark", declined: "dark" };
export const StatusBadge = ({ s }: { s: SubmissionStatus }) => <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge>;
/** Authority is a fact, not a warning, so it is plain text. */
export const TierBadge = ({ tier }: { tier: Tier }) => <span className="text-xs font-normal text-ink-2">{TIER_LABEL[tier]}</span>;
export function StartBadge({ days }: { days: number | null }) {
  if (days == null) return null;
  const text = days < 0 ? "Start date passed" : days === 0 ? "Starts today" : `in ${days} day${days === 1 ? "" : "s"}`;
  // Colour only when the date is close.
  return days > 14 ? <span className="whitespace-nowrap text-xs font-normal text-ink-3">{text}</span> : <Badge tone={days <= 7 ? "bad" : "warn"}>{text}</Badge>;
}
