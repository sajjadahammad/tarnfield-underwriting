import { AGENTS, type AgentName } from "./agents/prompts";
import { DECISION_LABEL, TIER_LABEL, type Clearance, type Completeness, type Extraction, type Triage } from "./types";

export type ViewStep = { agent: string; kind: "llm" | "rules"; latencyMs: number; finishReason?: string | null; error?: string | null; createdAt?: string };
export type Result = { text: string; flag?: boolean };
export type Results = Partial<Record<AgentName, Result>>;
export type NodeState = "done" | "flag" | "busy" | "failed" | "waiting";
export type RunPhase = "running" | "failed" | "finished" | "none";

export const ACTIVITY: Record<AgentName, [doing: string, done: string]> = {
  extraction: ["Reading the email and documents", "Read the email and documents"], clearance: ["Searching the policy system", "Searched the policy system"],
  completeness: ["Checking for missing information", "Checked for missing information"], triage: ["Checking the appetite guide", "Checked the appetite guide"],
};
const n = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/** What each agent found, in a few words. `flag` marks something a person should look at. `checking` is true while flagged values still wait for an assistant. */
export function agentResults(x: { extraction: Extraction | null; clearance: Clearance | null; completeness: Completeness | null; triage: Triage | null }, checking: boolean): Results {
  const { extraction: e, clearance: c, completeness: k, triage: t } = x;
  return {
    ...(e && { extraction: e.discrepancies.length ? { text: `${n(e.discrepancies.length, "difference")} found`, flag: true } : { text: `${n(e.locations.length, "location")}, ${n(e.claims.length, "claim")}` } }),
    ...(c && { clearance: { clear: { text: "No match found" }, existing_account: { text: "Existing account found" }, competing_broker: { text: "Competing broker found", flag: true } }[c.status] }),
    ...(k && { completeness: !k.complete ? { text: n(k.missing.length, "missing item"), flag: true } : !k.reviewFlags.length ? { text: "Nothing missing" } : checking ? { text: `${n(k.reviewFlags.length, "value")} to check`, flag: true } : { text: `${n(k.reviewFlags.length, "value")} flagged` } }),
    ...(t && { triage: { text: `${DECISION_LABEL[t.recommendation]}, ${TIER_LABEL[t.requiredAuthority]} decides`, flag: t.recommendation !== "quote" } }),
  };
}

/** Clearance ends with its check in code. The others end with the model's final answer. */
const handedOver = (s: ViewStep) => !s.error && (s.agent === "clearance" ? s.kind === "rules" : s.finishReason === "stop");

/** One entry per agent, and the agent at work with the time it began. */
export function agentView(o: { phase: RunPhase; trigger?: string; steps: ViewStep[]; results: Results; startedAt?: string | null }) {
  const { phase, steps, results } = o, last = steps.at(-1);
  // A corrected value keeps the first two agents' work, unless one of them never finished: then the pipeline reads everything again.
  const reread = steps.some((s) => s.agent === "extraction" || s.agent === "clearance");
  const keeps = o.trigger === "field_correction" && !reread && !!results.extraction && !!results.clearance;
  const first = keeps ? 2 : 0, lastAt = last ? AGENTS.indexOf(last.agent as AgentName) : first;
  // A failed run stopped in the agent that worked last. Only clearance shows for certain that it had finished.
  const moved = !!last && handedOver(last) && (phase === "running" || last.agent === "clearance");
  const at = phase === "running" || phase === "failed" ? Math.min(lastAt + (moved ? 1 : 0), AGENTS.length - 1) : AGENTS.length;
  const nodes = AGENTS.map((agent, i) => {
    const own = steps.filter((s) => s.agent === agent), r = results[agent];
    const node = (state: NodeState, text: string) => ({ agent, state, text, ms: own.length ? own.reduce((t, s) => t + s.latencyMs, 0) : null });
    if (phase === "none") return node("waiting", "Not run yet");
    if (i === at) return phase === "running" ? node("busy", ACTIVITY[agent][0]) : node("failed", "Stopped with an error");
    // Any saved result here belongs to an earlier run.
    if (i > at) return node("waiting", phase === "running" ? "Waiting" : "Not run");
    if (phase === "running") return node("done", i < first ? "Kept from the last run" : ACTIVITY[agent][1]);
    if (!own.length && !r) return node("waiting", "Not run");
    return node(r?.flag ? "flag" : "done", r?.text ?? ACTIVITY[agent][1]);
  });
  const current = phase === "running" ? AGENTS[at] : null;
  return { nodes, current, since: current ? (steps.findLast((s) => s.agent !== current)?.createdAt ?? o.startedAt ?? null) : null };
}
