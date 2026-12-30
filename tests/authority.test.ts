import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDecision } from "../src/lib/authority";
import type { Decision, Role, SubmissionStatus, Tier } from "../src/lib/types";

const check = (role: Role, decision: Decision, o: { status?: SubmissionStatus; recommendation?: Decision; tier?: Tier; complete?: boolean } = {}) =>
  checkDecision(role, decision, { status: o.status ?? "ready", recommendation: o.recommendation ?? "quote", requiredAuthority: o.tier ?? "underwriter", complete: o.complete ?? true });

test("only a role with enough authority can quote", () => {
  const roles: Role[] = ["underwriter", "senior_underwriter", "cuo"];
  const tiers: Tier[] = ["underwriter", "senior_underwriter", "cuo"];
  roles.forEach((r, i) => tiers.forEach((t, j) => assert.equal(check(r, "quote", { tier: t }).allowed, i >= j, `${r} quoting at ${t}`)));
});
test("assistants and compliance cannot decide", () => {
  for (const r of ["assistant", "compliance"] as Role[]) for (const d of ["quote", "decline", "refer"] as Decision[]) assert.equal(check(r, d).allowed, false);
});
test("an incomplete file cannot be quoted, but can be declined", () => {
  assert.equal(check("cuo", "quote", { complete: false }).allowed, false);
  assert.equal(check("underwriter", "decline", { complete: false }).allowed, true);
});
test("nothing can be decided before the file is ready or after it is closed", () => {
  for (const status of ["received", "processing", "failed", "assistant_review", "quoted", "declined"] as SubmissionStatus[]) assert.equal(check("cuo", "decline", { status }).allowed, false, status);
});
test("disagreeing with the agent is an override", () => {
  assert.equal(check("underwriter", "decline").isOverride, true);
  assert.equal(check("underwriter", "quote").isOverride, false);
  assert.equal(check("cuo", "quote", { recommendation: "decline" }).isOverride, true);
});
test("referring up for authority, or resolving a referral, is not an override", () => {
  assert.equal(check("underwriter", "refer", { tier: "senior_underwriter" }).isOverride, false);
  const r = check("senior_underwriter", "quote", { recommendation: "refer", tier: "senior_underwriter" });
  assert.deepEqual([r.allowed, r.isOverride, r.resolvesReferral], [true, false, true]);
});
test("the CUO has nobody to refer to", () => assert.equal(check("cuo", "refer").allowed, false));
