import assert from "node:assert/strict";
import { test } from "node:test";
import { settle } from "../src/lib/agents/triage";
import { GUIDE_V21 as g, GUIDE_V22_DRAFT } from "../src/lib/guide/content";
import { constructionClass, evaluateRules, requiredAuthority, resolveOutcome, ruledSections, tierForTiv } from "../src/lib/guide/evaluate";
import { startsLater } from "../src/lib/guide/schedule";
import type { Extraction } from "../src/lib/types";
import { claimOf, extraction, fieldOf, locationOf } from "./helpers";

const outcome = (x: Extraction, guide = g) => resolveOutcome(evaluateRules(x, guide));
const hits = (x: Extraction) => evaluateRules(x, g).filter((f) => f.outcome !== "pass").map((f) => f.sectionId);

test("authority changes just above $10M and $50M", () => {
  assert.equal(tierForTiv(10_000_000, g), "underwriter");
  assert.equal(tierForTiv(10_000_001, g), "senior_underwriter");
  assert.equal(tierForTiv(50_000_000, g), "senior_underwriter");
  assert.equal(tierForTiv(50_000_001, g), "cuo");
});
test("a guide exception needs one level more", () => {
  assert.equal(requiredAuthority(8_200_000, "refer", g).tier, "senior_underwriter");
  assert.equal(requiredAuthority(8_200_000, "quote", g).tier, "underwriter");
  assert.equal(requiredAuthority(60_000_000, "refer", g).tier, "cuo");
});
test("a clean file meets the guide", () => assert.equal(outcome(extraction()), "quote"));
test("an unlicensed state is declined", () => assert.equal(outcome(extraction({ locations: [locationOf(1, 5e6, { state: "California" })] })), "decline"));
test("frame, old buildings and large unsprinklered locations are referred", () => {
  assert.equal(outcome(extraction({ locations: [locationOf(1, 5e6, { construction: "Frame" })] })), "refer");
  assert.equal(outcome(extraction({ locations: [locationOf(1, 5e6, { year_built: 1950 })] })), "refer");
  assert.equal(outcome(extraction({ locations: [locationOf(1, 12e6, { sprinklered: "No" })] })), "refer");
});
test("masonry non-combustible is not read as non-combustible", () => {
  assert.notEqual(constructionClass("Masonry Non-Combustible", g)!.code, constructionClass("Non-Combustible", g)!.code);
});
test("loss triggers are strict at the limit", () => {
  const n = g.rules.loss.referClaimCount, one = g.rules.loss.referSingleIncurred;
  const file = (claims: number[]) => extraction({ claims: claims.map(claimOf), extra: [fieldOf("total_incurred_5yr", String(claims.reduce((a, b) => a + b, 0))), fieldOf("total_premium_5yr", "50000000")] });
  assert.deepEqual(hits(file(Array(n - 1).fill(1000))), []);
  assert.deepEqual(hits(file(Array(n).fill(1000))), [g.rules.loss.sectionId]);
  assert.deepEqual(hits(file([one])), []);
  assert.deepEqual(hits(file([one + 1])), [g.rules.loss.sectionId]);
});
test("a draft guide changes the result only when it is the guide in use", () => {
  const x = extraction({ claims: [claimOf(225_000)], extra: [fieldOf("total_incurred_5yr", "225000"), fieldOf("total_premium_5yr", "50000000")] });
  assert.equal(outcome(x), "quote");
  assert.equal(outcome(x, GUIDE_V22_DRAFT), "refer");
});
test("the model cannot overrule a rule", () => {
  const x = extraction({ locations: [locationOf(1, 5e6, { state: "CA" })] });
  const t = settle({ industryClass: g.rules.industries[0].code, industryReason: "", hazards: [], extraFindings: [], recommendation: "quote", summary: "" }, evaluateRules(x, g), x, g);
  assert.equal(t.recommendation, "decline");
  assert.equal(t.agentProposed, "quote");
  assert.ok(t.guardrail);
});
test("every rule cites a section that exists, inside a 22-page guide", () => {
  assert.equal(g.pageCount, 22);
  for (const f of evaluateRules(extraction(), g)) assert.ok(g.sections.some((s) => s.id === f.sectionId && s.page === f.page && s.page <= 22));
});
test("an approved guide waits for its effective date", () => {
  assert.equal(startsLater("2027-02-01", "2026-12-30"), true);
  assert.equal(startsLater("2027-02-01", "2027-02-01"), false);
});

test("the model cannot dispute a section that code tested, even one that passed quietly", () => {
  const x = extraction(), raw = { industryClass: g.rules.industries.find((i) => i.appetite === "accepted")!.code, industryReason: "", hazards: [], recommendation: "refer" as const, summary: "Refer this." };
  const t = settle({ ...raw, extraFindings: ruledSections(g).map((sectionId) => ({ sectionId, explanation: "Disputed" })) }, evaluateRules(x, g), x, g);
  assert.ok(!t.findings.some((f) => f.explanation === "Disputed"));
  assert.equal(t.recommendation, "quote");
  assert.match(t.summary, /Quote: no excluded or referral result/);
});
test("a summary that agrees with the result is kept", () => {
  const x = extraction(), t = settle({ industryClass: g.rules.industries.find((i) => i.appetite === "accepted")!.code, industryReason: "", hazards: [], extraFindings: [], recommendation: "quote", summary: "Dry goods." }, evaluateRules(x, g), x, g);
  assert.equal(t.summary, "Dry goods.");
});
