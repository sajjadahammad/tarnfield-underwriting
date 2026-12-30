"use client";
import { Check, CircleAlert, Loader, Minus, RotateCw } from "lucide-react";
import { useState } from "react";
import { AGENT_LABEL, AGENTS, type AgentName } from "@/lib/agents/prompts";
import { api, useAction } from "@/lib/client";
import type { Detail, RunView } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

type Step = Pick<RunView["steps"][number], "agent" | "stepNumber" | "kind" | "modelId" | "promptVersion" | "appetiteGuideVersion" | "toolCalls" | "latencyMs" | "tokenUsage"> & { error?: string | null };
const secs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

/** Four agent nodes on a dotted grid. Each opens its full trace. */
export function AgentNodes({ steps, running, flags = {} }: { steps: Step[]; running: boolean; flags?: Partial<Record<AgentName, string>> }) {
  const [open, setOpen] = useState<AgentName | null>(null);
  const last = steps.at(-1)?.agent as AgentName | undefined, current = running ? (last ?? "extraction") : null, mine = steps.filter((s) => s.agent === open);
  return (
    <>
      <ol className="dotted flex flex-wrap items-center gap-2 rounded-item border border-line p-3">
        {AGENTS.map((a, i) => {
          const s = steps.filter((x) => x.agent === a), failed = !running && !!s.at(-1)?.error, busy = current === a, ms = s.reduce((n, x) => n + x.latencyMs, 0);
          const Icon = busy ? Loader : failed ? CircleAlert : s.length ? Check : Minus;
          return (
            <li key={a} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden className="hidden h-px w-3 bg-line-strong 2xl:block" />}
              <button type="button" disabled={!s.length} onClick={() => setOpen(a)} className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60", busy ? "border-ink bg-ink text-white" : failed ? "border-bad-dot/30 bg-bad-bg text-bad" : flags[a] ? "border-warn-dot/30 bg-warn-bg text-warn" : "border-line bg-white hover:border-line-strong")}>
                <Icon aria-hidden className={cn("size-3.5", busy && "animate-spin", s.length && !busy && !failed && !flags[a] && "text-ok-dot")} />{i + 1}. {AGENT_LABEL[a]}
                {(flags[a] || (s.length > 0 && !busy)) && <span className="font-normal opacity-75 tabular-nums">{flags[a] ?? secs(ms)}</span>}
              </button>
            </li>
          );
        })}
      </ol>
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
  const flags: Partial<Record<AgentName, string>> = running ? {} : {
    ...(d.extraction?.discrepancies.length ? { extraction: `${d.extraction.discrepancies.length} flagged` } : {}), ...(d.clearance?.status === "competing_broker" ? { clearance: "Competing broker" } : {}),
    ...(d.completeness && !d.completeness.complete ? { completeness: `${d.completeness.missing.length} missing` } : {}),
  };
  return (
    <section aria-label="Agent pipeline" className="card p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-card font-semibold">Agent pipeline</h2>
        {!closed && <Button size="sm" variant={d.run ? "ghost" : "primary"} dot={!d.run} disabled={!!busy || running} onClick={() => void run("process", () => api(`/api/submissions/${d.id}/process`), "The agents have started")}>{d.run && <RotateCw className="size-3.5" />}{running ? "Working" : d.run ? "Run again" : "Run agents"}</Button>}
      </div>
      <AgentNodes steps={d.run?.steps ?? []} running={running} flags={flags} />
      {d.status === "failed" && d.run?.error && <p role="alert" className="mt-3 rounded-control bg-bad-bg px-3 py-2 text-bad">The run stopped: {d.run.error}</p>}
      {!d.run && <p className="mt-3 text-ink-2">The agents have not read this submission yet.</p>}
    </section>
  );
}
