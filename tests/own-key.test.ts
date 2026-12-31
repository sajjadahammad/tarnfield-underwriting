import assert from "node:assert/strict";
import { test } from "node:test";
import { APICallError } from "ai";
import { explain, ownKeyInput, ownKeyView, seal, unseal } from "../src/lib/own-key";

process.env.BETTER_AUTH_SECRET = "test-secret-that-is-long-enough-for-this";
const k = ownKeyInput.parse({ provider: "openai", key: " sk-test-1234567890 ", model: "" });
test("a saved key opens only for its owner, unchanged and with the same server secret", () => {
  const v = seal(k, "uw-1");
  assert.ok(!v.includes("sk-test") && !Buffer.from(v, "base64url").toString("latin1").includes("sk-test"));
  assert.deepEqual(unseal(v, "uw-1"), k);
  assert.equal(unseal(v, "cuo-1"), null);
  assert.equal(unseal(`${v.slice(0, -2)}${v.endsWith("AA") ? "BB" : "AA"}`, "uw-1"), null);
  assert.equal(unseal("junk", "uw-1"), null);
  const old = process.env.BETTER_AUTH_SECRET; process.env.BETTER_AUTH_SECRET = "x".repeat(40);
  assert.equal(unseal(v, "uw-1"), null); process.env.BETTER_AUTH_SECRET = old;
});
test("the browser sees only the last four characters", () => assert.deepEqual(ownKeyView(k), { provider: "openai", model: "gpt-6-astra", ending: "7890" }));
test("only known providers and plain model names are accepted", () => {
  for (const bad of [{ provider: "local" }, { provider: "test-double" }, { model: "../../files" }, { model: "a/b" }, { key: "short" }, { key: "has a space in it" }]) assert.equal(ownKeyInput.safeParse({ provider: "openai", key: "sk-test-1234567890", ...bad }).success, false, JSON.stringify(bad));
});
test("provider errors are explained without repeating the key", () => {
  const e = (statusCode: number, message: string) => explain(new APICallError({ message, statusCode, url: "", requestBodyValues: {} }), k);
  assert.match(e(401, `Incorrect API key provided: ${k.key}`), /did not accept/);
  assert.match(e(400, "Your credit balance is too low"), /no credit/);
  assert.match(e(429, "You exceeded your current quota"), /no credit or quota/);
  assert.match(e(404, "model not found"), /does not offer/);
  assert.match(e(503, "overloaded"), /busy/);
  assert.ok(!e(401, `Incorrect API key provided: ${k.key}`).includes(k.key));
});
