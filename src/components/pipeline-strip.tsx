"use client";
import { Check, CircleAlert, RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ACTIVITY, agentResults, agentView, type NodeState, type Results, type RunPhase } from "@/lib/agent-view";
import { AGENT_LABEL, type AgentName } from "@/lib/agents/prompts";
import { api, useAction } from "@/lib/client";
import type { Detail, RunView } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { Spinner } from "./ui/spinner";

type Step = Pick<RunView["steps"][number], "agent" | "stepNumber" | "kind" | "modelId" | "promptVersion" | "appetiteGuideVersion" | "toolCalls" | "latencyMs" | "tokenUsage"> & { error?: string | null; finishReason?: string | null; createdAt?: string };
const secs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

const clock = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`);
/** A clock that ticks only while `on`, so a slow model does not look stuck. */
function useSecondsSince(on: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { if (!on) return; const tick = () => setNow(Date.now()); tick(); const id = setInterval(tick, 1000); return () => clearInterval(id); }, [on]);
  return (from: string | null | undefined) => (on && from && now != null ? Math.max(0, Math.floor((now - Date.parse(from)) / 1000)) : 0);
}

const NODE: Record<NodeState, string> = { done: "border-ok-dot bg-ok-bg text-ok", flag: "border-warn-dot bg-warn-bg text-warn", busy: "border-ink bg-ink text-white", failed: "border-bad-dot bg-bad-bg text-bad", waiting: "border-line-strong bg-white" };
/** The four agents in order, each with what it found. Selecting one opens its full trace. A row when there is room, a list when there is not. */
export function AgentNodes({ steps, phase, trigger, results, startedAt }: { steps: Step[]; phase: RunPhase; trigger?: string; results: Results; startedAt?: string | null }) {
  const [open, setOpen] = useState<AgentName | null>(null), secondsSince = useSecondsSince(phase === "running"), mine = steps.filter((s) => s.agent === open);
  const { nodes, current, since } = agentView({ phase, trigger, steps, results, startedAt });
  return (
    <>
      <p role="status" className="sr-only">{current ? `${AGENT_LABEL[current]}: ${ACTIVITY[current][0]}` : ""}</p>
      <div className="@container"><ol className="@xl:flex">
        {nodes.map(({ agent: a, state, text, ms }, i) => {
          const time = state === "busy" ? clock(secondsSince(since)) : ms == null ? null : ms < 1000 ? "Under 1 s" : secs(ms), last = i === nodes.length - 1;
          return (
            <li key={a} aria-current={state === "busy" ? "step" : undefined} className="flex gap-3 @xl:block @xl:min-w-0 @xl:flex-1">
              <span aria-hidden className="flex flex-col items-center @xl:flex-row">
                <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border", NODE[state])}>{state === "busy" ? <Spinner className="size-3" /> : state === "done" ? <Check className="size-3.5" /> : state === "waiting" ? null : <CircleAlert className="size-3.5" />}</span>
                {!last && <span className={cn("w-px flex-1 @xl:h-px @xl:w-auto", state === "done" || state === "flag" ? "bg-ink-3" : "bg-line-strong")} />}
              </span>
              <button type="button" disabled={ms == null} onClick={() => setOpen(a)} className={cn("group block min-w-0 text-left @xl:mt-2 @xl:pb-0 @xl:pr-4", !last && "pb-4", state === "waiting" && "text-ink-3")}>
                <span className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium group-enabled:group-hover:underline">{AGENT_LABEL[a]}</span>{time && <span className="text-micro tabular-nums text-ink-3">{time}</span>}</span>
                <span className={cn("block text-xs", state === "flag" ? "font-medium text-warn" : state === "failed" ? "text-bad" : state === "waiting" ? "" : "text-ink-2")}>{text}</span>
              </button>
            </li>
          );
        })}
      </ol></div>
      {secondsSince(startedAt) >= 60 && <p className="caption mt-3">You can leave this page. The agents keep working.</p>}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open ? AGENT_LABEL[open] : ""} description={open ? `${mine.length} step${mine.length === 1 ? "" : "s"}, ${secs(mine.reduce((n, x) => n + x.latencyMs, 0))}, ${mine.reduce((n, x) => n + x.tokenUsage.totalTokens, 0).toLocaleString("en-US")} tokens` : undefined}>
        <ol className="space-y-3">{mine.map((s, i) => (
          <li key={i} className="card p-4">
            <div className="mb-3 flex items-center justify-between"><span className="font-semibold">Step {i + 1}</span><Badge tone={s.error ? "bad" : s.kind === "rules" ? "mute" : "source"}>{s.error ? "Failed" : s.kind === "rules" ? "Rules, no model" : "Model"}</Badge></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">{[["Model", s.modelId], ["Prompt version", s.promptVersion], ["Guide version", s.appetiteGuideVersion], ["Latency", secs(s.latencyMs)], ["Tokens in", s.tokenUsage.inputTokens.toLocaleString("en-US")], ["Tokens out", s.tokenUsage.outputTokens.toLocaleString("en-US")]].map(([k, v]) => <div key={k}><dt className="caption">{k}</dt><dd className="cite break-all">{v}</dd></div>)}</dl>
            {s.error && <p className="mt-3 rounded-control bg-bad-bg px-3 py-2 text-xs text-bad">{s.error}</p>}
            {s.toolCalls.map((c, j) => (
              <details key={j} className="mt-3 rounded-control border border-line bg-subtle"><summary className="cite cursor-pointer px-3 py-2">{c.name}<span className="text-ink-3">{c.origin === "pipeline" ? " · run by code" : " · called by the agent"}</span></summary>
                <pre className="table-scroll-area whitespace-pre-wrap break-words border-t border-line px-3 py-2 font-mono text-micro text-ink-2">{`Input\n${JSON.stringify(c.input, null, 2)}\n\nOutput\n${JSON.stringify(c.output, null, 2)}`}</pre></details>
            ))}
          </li>
        ))}</ol>
      </Sheet>
    </>
  );
}

export function PipelineStrip({ d }: { d: Detail }) {
  const { busy, run } = useAction(), running = d.status === "processing", closed = ["quoted", "declined"].includes(d.status);
  const phase: RunPhase = !d.run ? "none" : running ? "running" : d.status === "failed" ? "failed" : "finished";
  const steps = d.run?.steps ?? [], took = phase === "finished" && d.run?.finishedAt ? Date.parse(d.run.finishedAt) - Date.parse(d.run.startedAt) : null;
  return (
    <section aria-label="Agent pipeline" className="card p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3"><h2 className="text-card font-semibold">Agent pipeline</h2>{took != null && <span className="caption tabular-nums">Finished in {took < 1000 ? "under 1 s" : clock(Math.round(took / 1000))}</span>}</div>
        {!closed && <Button size="sm" variant={d.run ? "ghost" : "primary"} loading={!!busy || running} onClick={() => void run("process", () => api(`/api/submissions/${d.id}/process`), "The agents have started")}>{d.run && !busy && !running && <RotateCw className="size-3.5" />}{busy ? "Starting" : running ? "Working" : d.run ? "Run again" : "Run agents"}</Button>}
      </div>
      <AgentNodes steps={steps} phase={phase} trigger={d.run?.trigger} results={agentResults(d, d.status === "assistant_review")} startedAt={d.run?.startedAt} />
      {d.status === "failed" && d.run?.error && <p role="alert" className="mt-3 rounded-control bg-bad-bg px-3 py-2 text-bad">The run stopped: {d.run.error}</p>}
    </section>
  );
}
