import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { providerStatus } from "../src/lib/agents/provider";

const before = { ...process.env };
afterEach(() => { process.env = { ...before }; });
test("a model on someone's computer does not count as set up on a hosted site", () => {
  Object.assign(process.env, { LLM_PROVIDER: "local", LOCAL_LLM_BASE_URL: "http://127.0.0.1:8091/v1" }); delete process.env.VERCEL;
  assert.equal(providerStatus().ready, true);
  process.env.VERCEL = "1"; assert.equal(providerStatus().ready, false);
  delete process.env.LOCAL_LLM_BASE_URL; assert.equal(providerStatus().ready, false, "the default address is local too");
  process.env.LOCAL_LLM_BASE_URL = "https://models.example.com/v1"; assert.equal(providerStatus().ready, true);
  assert.equal(providerStatus({ provider: "openai", key: "k", model: "m" }).ready, true, "a person's own key still works");
});
