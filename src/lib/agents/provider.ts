import type { LanguageModel } from "ai";
import { providerInfo } from "@/lib/models";
import type { OwnKey } from "@/lib/own-key";

export type ProviderName = "anthropic" | "openai" | "google" | "mistral" | "local" | "test-double";
type Effort = "low" | "medium" | "high";

const DEFAULT_MODEL: Record<ProviderName, string> = {
  anthropic: providerInfo("anthropic").model,
  openai: providerInfo("openai").model,
  google: providerInfo("google").model,
  mistral: providerInfo("mistral").model,
  local: "mlx-community/Qwen3.5-4B-MLX-4bit",
  "test-double": "test-double",
};
const KEY_VAR: Record<ProviderName, string | null> = {
  anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY", google: "GOOGLE_GENERATIVE_AI_API_KEY", mistral: "MISTRAL_API_KEY", local: null, "test-double": null,
};

export type ProviderStatus = { provider: ProviderName; modelId: string; ready: boolean; problem: string | null };

/** The model a run will use: the person's own key if they gave one, otherwise the server's. */
export function providerStatus(own?: OwnKey): ProviderStatus {
  if (own) return { provider: own.provider, modelId: own.model, ready: true, problem: null };
  const raw = (process.env.LLM_PROVIDER || "anthropic").toLowerCase();
  if (!(raw in DEFAULT_MODEL)) return { provider: "anthropic", modelId: "none", ready: false, problem: `LLM_PROVIDER "${raw}" is not supported. Use anthropic, openai, google, mistral or local.` };
  const provider = raw as ProviderName;
  const modelId = process.env.LLM_MODEL || DEFAULT_MODEL[provider];
  if (provider === "test-double" && process.env.NODE_ENV === "production")
    return { provider, modelId, ready: false, problem: "The test double cannot run in production. Set LLM_PROVIDER to a real provider." };
  // A hosted site has no model server beside it, so an address on this machine can never answer there.
  if (provider === "local" && process.env.VERCEL && /^https?:\/\/(localhost|127\.|\[::1\])/.test(process.env.LOCAL_LLM_BASE_URL || "http://127.0.0.1"))
    return { provider, modelId, ready: false, problem: "LLM_PROVIDER is local, and a hosted site cannot reach a model on your computer." };
  const key = KEY_VAR[provider];
  if (key && !process.env[key]) return { provider, modelId, ready: false, problem: `${key} is not set, so the agents cannot run.` };
  return { provider, modelId, ready: true, problem: null };
}

/** Longest one agent may take, including its retries. */
export const agentTimeoutMs = () => Math.max(30, Number(process.env.LLM_TIMEOUT_SECONDS) || 150) * 1000;

export class ProviderNotReady extends Error {}

/** The only place in the codebase that knows which vendor is in use. */
export async function getModel(own?: OwnKey): Promise<{ model: LanguageModel; modelId: string; providerOptions: NonNullable<Parameters<typeof import("ai").generateText>[0]["providerOptions"]> }> {
  const s = providerStatus(own), apiKey = own?.key;
  if (!s.ready) throw new ProviderNotReady(s.problem ?? "No LLM provider is configured.");
  const effort = (["low", "medium", "high"].includes(process.env.LLM_EFFORT ?? "") ? process.env.LLM_EFFORT : "medium") as Effort;
  const modelId = `${s.provider}/${s.modelId}`;
  switch (s.provider) {
    case "anthropic": {
      const { createAnthropic } = await import("@ai-sdk/anthropic");
      // Fallbacks: if a safety classifier stops a turn, the API retries it on a recommended model.
      return { model: createAnthropic({ apiKey })(s.modelId), modelId, providerOptions: { anthropic: { effort, fallbacks: "default" } } };
    }
    case "openai": {
      const { createOpenAI } = await import("@ai-sdk/openai");
      return { model: createOpenAI({ apiKey })(s.modelId), modelId, providerOptions: { openai: { reasoningEffort: effort } } };
    }
    case "google": {
      const { createGoogleGenerativeAI } = await import("@ai-sdk/google");
      return { model: createGoogleGenerativeAI({ apiKey })(s.modelId), modelId, providerOptions: { google: { thinkingConfig: { thinkingLevel: effort } } } };
    }
    case "mistral": {
      const { createMistral } = await import("@ai-sdk/mistral");
      // Reasoning on these models is either off or on.
      return { model: createMistral({ apiKey })(s.modelId), modelId, providerOptions: { mistral: { reasoningEffort: effort === "low" ? "none" : "high" } } };
    }
    case "local": {
      const { localModel } = await import("./local");
      return { model: localModel(s.modelId), modelId, providerOptions: {} };
    }
    case "test-double": {
      const { testDouble } = await import("./test-double");
      return { model: testDouble(), modelId, providerOptions: {} };
    }
  }
}
