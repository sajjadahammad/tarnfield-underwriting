import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { generateText, isStepCount, Output, tool } from "ai";
import { z } from "zod";
import { fixNumbers, localModel } from "../src/lib/agents/local";

test("text becomes a number only where the schema requires a number", () => {
  const s = { properties: { row: { anyOf: [{ type: "integer" }, { type: "null" }] }, name: { type: "string" }, rows: { type: "array", items: { type: "number" } } } };
  assert.deepEqual(fixNumbers({ row: "8", name: "8", rows: ["1", 2, "x"] }, s), { row: 8, name: "8", rows: [1, 2, "x"] });
  assert.deepEqual(fixNumbers({ row: "", other: "5" }, s), { row: "", other: "5" });
});
test("a local model uses its tools before it is held to a format", async () => {
  const seen: { tools: boolean; format: boolean }[] = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    const q = JSON.parse(body), tools = !!q.tools, format = !!q.response_format, used = q.messages.some((m: { role: string }) => m.role === "tool");
    seen.push({ tools, format });
    const message = format ? { role: "assistant", content: '{"found":0}' } : used ? { role: "assistant", content: "Done." } : { role: "assistant", content: null, tool_calls: [{ id: "1", type: "function", function: { name: "search", arguments: '{"page":"1"}' } }] };
    res.setHeader("content-type", "application/json").end(JSON.stringify({ id: "x", created: 0, model: "m", choices: [{ index: 0, message, finish_reason: message.content ? "stop" : "tool_calls" }], usage: { prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 } }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.LOCAL_LLM_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
  let page: unknown;
  const r = await generateText({ model: localModel("m"), prompt: "Search.", output: Output.object({ schema: z.object({ found: z.number() }) }), stopWhen: isStepCount(5), tools: { search: tool({ inputSchema: z.object({ page: z.number() }), execute: async (i) => { page = i.page; return []; } }) } }).finally(() => server.close());
  assert.equal(page, 1);
  assert.deepEqual(r.output, { found: 0 });
  assert.deepEqual(seen, [{ tools: true, format: false }, { tools: true, format: false }, { tools: false, format: true }]);
  assert.equal(r.finalStep.usage.inputTokens, 20);
});
test("a local model that loops is asked again with some randomness", async () => {
  const temps: unknown[] = [];
  const server = createServer(async (req, res) => {
    let body = ""; for await (const c of req) body += c;
    const q = JSON.parse(body); temps.push(q.temperature ?? null); assert.ok(q.max_tokens <= 7000);
    const looping = q.temperature == null;
    res.setHeader("content-type", "application/json").end(JSON.stringify({ id: "x", created: 0, model: "m", choices: [{ index: 0, message: { role: "assistant", content: looping ? '{"found":1111' : '{"found":1}' }, finish_reason: looping ? "length" : "stop" }], usage: { prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 } }));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  process.env.LOCAL_LLM_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
  const r = await generateText({ model: localModel("m"), prompt: "Count.", maxOutputTokens: 16_000, output: Output.object({ schema: z.object({ found: z.number() }) }) }).finally(() => server.close());
  assert.deepEqual(r.output, { found: 1 });
  assert.deepEqual(temps, [null, 0.6]);
});
