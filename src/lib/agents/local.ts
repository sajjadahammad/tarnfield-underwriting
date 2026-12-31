import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { type LanguageModelMiddleware, wrapLanguageModel } from "ai";

/** Tool rounds after which a small model must answer, so it cannot search in circles. */
const MAX_ROUNDS = 4;
/** Longest answer to wait for. A full extraction needs about 3,500 tokens, so more than this means the model is repeating itself. */
const MAX_ANSWER = 7000;
type Usage = Awaited<ReturnType<NonNullable<LanguageModelMiddleware["wrapGenerate"]>>>["usage"];
const sum = (a?: number, b?: number) => (a == null && b == null ? undefined : (a ?? 0) + (b ?? 0));
const add = (a: Usage, b: Usage): Usage => ({
  ...b,
  inputTokens: { ...b.inputTokens, total: sum(a.inputTokens.total, b.inputTokens.total) },
  outputTokens: { ...b.outputTokens, total: sum(a.outputTokens.total, b.outputTokens.total) },
});

type Schema = { type?: string | string[]; anyOf?: Schema[]; properties?: Record<string, Schema>; items?: Schema };
/** Small models often write "8" where a number is due. Converts text to a number only where the schema allows no text. */
export function fixNumbers(v: unknown, s?: Schema): unknown {
  if (!s) return v;
  const kinds = [s, ...(s.anyOf ?? [])], types = kinds.flatMap((k) => k.type ?? []);
  if (typeof v === "string") return v.trim() && !types.includes("string") && types.some((t) => t === "number" || t === "integer") && Number.isFinite(Number(v)) ? Number(v) : v;
  if (Array.isArray(v)) { const items = kinds.find((k) => k.items)?.items; return v.map((x) => fixNumbers(x, items)); }
  if (v && typeof v === "object") { const props = kinds.find((k) => k.properties)?.properties; return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fixNumbers(x, props?.[k])])); }
  return v;
}
function fixCall(input: string, schema?: Schema) {
  try { return JSON.stringify(fixNumbers(JSON.parse(input), schema)); } catch { return input; }
}

/**
 * Local servers enforce a JSON format from the first token, so a model asked for tools and a format together
 * never calls a tool and invents the answer. This asks for tools first, and for the format once no more are needed.
 */
const toolsThenFormat: LanguageModelMiddleware = {
  specificationVersion: "v4",
  wrapGenerate: async ({ params: asked, model }) => {
    const params = { ...asked, maxOutputTokens: Math.min(asked.maxOutputTokens ?? MAX_ANSWER, MAX_ANSWER) };
    const format = params.responseFormat;
    if (format?.type !== "json") return model.doGenerate(params);
    let first: Awaited<ReturnType<typeof model.doGenerate>> | undefined;
    if (params.tools?.length && params.prompt.filter((m) => m.role === "tool").length < MAX_ROUNDS) {
      first = await model.doGenerate({ ...params, responseFormat: { type: "text" } });
      if (first.content.some((c) => c.type === "tool-call")) {
        const schema = (name: string) => { const t = params.tools?.find((x) => x.type === "function" && x.name === name); return t?.type === "function" ? (t.inputSchema as Schema) : undefined; };
        return { ...first, content: first.content.map((c) => (c.type === "tool-call" ? { ...c, input: fixCall(c.input, schema(c.toolName)) } : c)) };
      }
    }
    // The server enforces the schema but does not show it to the model.
    const schema = `Reply with one JSON object that follows this schema. Use only facts from the documents and tool results.\n${JSON.stringify(format.schema)}`;
    // Its first answer is kept, so the second step only has to put it in the right shape.
    const said = first?.finishReason.unified === "stop" ? first.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("").trim() : "";
    const prompt: typeof params.prompt = [...params.prompt, ...(said ? [{ role: "assistant" as const, content: [{ type: "text" as const, text: said }] }] : []), { role: "user", content: [{ type: "text", text: schema }] }];
    const answer = (temperature?: number) => model.doGenerate({ ...params, tools: undefined, toolChoice: undefined, prompt, ...(temperature == null ? {} : { temperature }) });
    let last = await answer(), usage = first ? add(first.usage, last.usage) : last.usage;
    // Local servers pick the likeliest word every time, so asking again would repeat the same loop. Some randomness breaks it.
    if (last.finishReason.unified === "length") { last = await answer(0.6); usage = add(usage, last.usage); }
    return { ...last, usage };
  },
};

/** Any server on this computer that speaks the OpenAI chat API: MLX, Ollama, LM Studio, llama.cpp. */
export function localModel(modelId: string) {
  const provider = createOpenAICompatible({ name: "local", baseURL: process.env.LOCAL_LLM_BASE_URL || "http://127.0.0.1:8080/v1", supportsStructuredOutputs: true });
  return wrapLanguageModel({ model: provider(modelId), middleware: toolsThenFormat });
}
