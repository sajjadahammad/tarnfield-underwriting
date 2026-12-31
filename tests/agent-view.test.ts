import assert from "node:assert/strict";
import { test } from "node:test";
import { agentResults, agentView, type Results, type ViewStep } from "../src/lib/agent-view";

const at = (s: number) => new Date(Date.UTC(2026, 11, 31, 12, 0, s)).toISOString();
const llm = (agent: string, s = 0, o: Partial<ViewStep> = {}): ViewStep => ({ agent, kind: "llm", latencyMs: 1000, finishReason: "stop", createdAt: at(s), ...o });
const rules = (agent: string, s = 0) => llm(agent, s, { kind: "rules", finishReason: "done" });
const saved: Results = { extraction: { text: "E" }, clearance: { text: "C" }, completeness: { text: "K" }, triage: { text: "T" } };
const show = (o: Parameters<typeof agentView>[0]) => agentView(o).nodes.map((x) => `${x.state}: ${x.text}`);

test("a failed re-run does not show results from the run before", () => {
  assert.deepEqual(show({ phase: "failed", steps: [llm("extraction", 0, { finishReason: "error", error: "x" })], results: saved }), ["failed: Stopped with an error", "waiting: Not run", "waiting: Not run", "waiting: Not run"]);
});
test("a failure in an agent's own code is shown on that agent", () => {
  assert.deepEqual(show({ phase: "failed", steps: [llm("extraction"), llm("clearance")], results: saved }).slice(0, 3), ["done: E", "failed: Stopped with an error", "waiting: Not run"]);
  assert.equal(agentView({ phase: "failed", steps: [llm("extraction"), llm("clearance"), rules("clearance")], results: saved }).nodes[2].state, "failed", "clearance had finished");
});
test("work is called kept only when it really was", () => {
  const run = { phase: "running" as const, trigger: "field_correction" };
  assert.deepEqual(show({ ...run, steps: [], results: saved }), ["done: Kept from the last run", "done: Kept from the last run", "busy: Checking for missing information", "waiting: Waiting"]);
  assert.equal(agentView({ ...run, steps: [], results: { extraction: { text: "E" } } }).current, "extraction", "clearance never finished, so everything is read again");
  assert.equal(show({ ...run, steps: [llm("extraction")], results: saved })[0], "done: Read the email and documents");
  assert.equal(show({ phase: "finished", trigger: "field_correction", steps: [rules("completeness"), llm("triage")], results: saved })[0], "done: E");
});
test("the working agent is timed from when the one before it finished", () => {
  const o = { phase: "running" as const, results: {}, startedAt: at(0) };
  assert.equal(agentView({ ...o, steps: [] }).since, at(0));
  assert.deepEqual([agentView({ ...o, steps: [llm("extraction", 40)] }).current, agentView({ ...o, steps: [llm("extraction", 40)] }).since], ["clearance", at(40)]);
  assert.equal(agentView({ ...o, steps: [llm("extraction", 40), llm("clearance", 44)] }).current, "clearance", "its check in code is still to come");
  assert.deepEqual([agentView({ ...o, steps: [llm("extraction", 40), llm("clearance", 44), rules("clearance", 45)] }).current, agentView({ ...o, steps: [llm("extraction", 40), rules("clearance", 45)] }).since], ["completeness", at(45)]);
});
test("values stop asking for a check once a person has confirmed them", () => {
  const x = { extraction: null, clearance: null, triage: null, completeness: { complete: true, missing: [], reviewFlags: [{}, {}] } } as unknown as Parameters<typeof agentResults>[0];
  assert.deepEqual(agentResults(x, true).completeness, { text: "2 values to check", flag: true }); assert.deepEqual(agentResults(x, false).completeness, { text: "2 values flagged" });
});
test("a submission nobody has run shows four waiting agents", () => { assert.deepEqual(show({ phase: "none", steps: [], results: {} }), Array(4).fill("waiting: Not run yet")); });
