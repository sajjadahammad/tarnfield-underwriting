import { generateText, isStepCount, NoObjectGeneratedError, NoOutputGeneratedError, Output, type ToolSet } from "ai";
import type { z } from "zod";
import { db, t } from "@/db";
import type { TokenUsage, ToolCallLog } from "@/db/schema";
import type { Guide } from "@/lib/guide/types";
import type { PolicyClient } from "@/lib/policy/client";
import type { OwnKey } from "@/lib/own-key";
import { agentTimeoutMs, getModel } from "./provider";
import type { AgentName } from "./prompts";

export type AgentContext = {
  runId: string; guide: Guide; policy: PolicyClient;
  /** Set when the person who started the run uses their own provider key. */
  own?: OwnKey;
  prompts: Record<AgentName, { version: string; body: string }>;
};
/** Some providers repeat the key in their error text. It must never be stored. */
export const withoutKey = (text: string, own?: OwnKey) => (own ? text.replaceAll(own.key, "[key]") : text);
const NO_TOKENS: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
const clip = (v: unknown, max = 6000): unknown => {
  const s = JSON.stringify(v ?? null);
  return s.length <= max ? v ?? null : { truncated: true, preview: s.slice(0, max) };
};

/** Logs work done by code, so the trace shows rules and model calls side by side. */
export async function logRules(ctx: AgentContext, agent: AgentName, o: { output: string; latencyMs: number; toolCalls?: ToolCallLog[] }) {
  await db.insert(t.agentSteps).values({
    runId: ctx.runId, agent, stepNumber: 0, kind: "rules", modelId: "rules-engine", promptVersion: "n/a",
    appetiteGuideVersion: ctx.guide.version, toolCalls: (o.toolCalls ?? []).map((c) => ({ ...c, output: clip(c.output) })),
    latencyMs: Math.round(o.latencyMs), tokenUsage: NO_TOKENS, finishReason: "done", output: o.output,
  });
}

/**
 * Runs one agent as a tool loop that ends in schema-checked output.
 * Every model step is written to agent_steps before the next one begins.
 */
export async function runAgent<S extends z.ZodType>(ctx: AgentContext, o: {
  agent: AgentName; prompt: string; schema: S; tools: ToolSet; maxSteps?: number;
}): Promise<z.infer<S>> {
  const { model, modelId, providerOptions } = await getModel(ctx.own);
  const prompt = ctx.prompts[o.agent];
  const base = { runId: ctx.runId, agent: o.agent, kind: "llm" as const, modelId, promptVersion: prompt.version, appetiteGuideVersion: ctx.guide.version };

  for (let attempt = 1; ; attempt++) {
    let started = performance.now(), step = 0;
    try {
      const res = await generateText({
        model, providerOptions, instructions: prompt.body, prompt: o.prompt, tools: o.tools,
        output: Output.object({ schema: o.schema }),
        stopWhen: isStepCount(o.maxSteps ?? 8), maxOutputTokens: 16_000, maxRetries: 5, timeout: agentTimeoutMs(),
        // Current name for onStepFinish, which AI SDK 7 deprecates.
        onStepEnd: async (s) => {
          const now = performance.now();
          await db.insert(t.agentSteps).values({
            ...base, stepNumber: s.stepNumber, latencyMs: Math.round(now - started), finishReason: s.finishReason, output: s.text || null,
            toolCalls: s.toolCalls.map((c) => ({ name: c.toolName, input: c.input, output: clip(s.toolResults.find((r) => r.toolCallId === c.toolCallId)?.output), origin: "model" as const })),
            tokenUsage: { inputTokens: s.usage.inputTokens ?? 0, outputTokens: s.usage.outputTokens ?? 0, totalTokens: s.usage.totalTokens ?? 0 },
          });
          step = s.stepNumber + 1; started = performance.now();
        },
      });
      return res.output as z.infer<S>;
    } catch (e) {
      const invalid = NoObjectGeneratedError.isInstance(e) || NoOutputGeneratedError.isInstance(e);
      await db.insert(t.agentSteps).values({
        ...base, stepNumber: step, latencyMs: Math.round(performance.now() - started), tokenUsage: NO_TOKENS, finishReason: "error",
        error: withoutKey(`${(e as Error).name}: ${(e as Error).message}`, ctx.own).slice(0, 1000),
      });
      // A reply that misses the schema is worth one fresh attempt. Provider errors already had their retries.
      if (invalid && attempt < 2) continue;
      throw e;
    }
  }
}
