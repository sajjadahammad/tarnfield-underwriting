import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { demoAccounts, registrationProblem } from "../src/lib/demo";

const before = process.env.DEMO_MODE;
afterEach(() => { if (before === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = before; });
test("demo accounts are offered only when the setting is exactly true", () => {
  for (const v of [undefined, "", "false", "1", "TRUE"]) { if (v === undefined) delete process.env.DEMO_MODE; else process.env.DEMO_MODE = v; assert.equal(demoAccounts().length, 0, String(v)); }
  process.env.DEMO_MODE = "true"; assert.deepEqual(demoAccounts().map((a) => a.role), ["assistant", "underwriter", "senior_underwriter", "cuo", "compliance"]);
});
test("nobody can register under a name that is already in the records, or a staff address", () => {
  const taken = ["Gordon Blythe"];
  assert.equal(registrationProblem("Asha O'Neil-Rao", "asha@example.com", taken), null); assert.equal(registrationProblem("José Díaz", "j@example.com", taken), null);
  for (const n of ["Gordon Blythe", "gordon  blythe", "Gordon-Blythe.", "A", "<b>Asha</b>", "x".repeat(61)]) assert.ok(registrationProblem(n, "a@example.com", taken), n);
  for (const e of ["gordon.b@tarnfield.example", "a@mail.TARNFIELD.example"]) assert.ok(registrationProblem("Asha Rao", e, taken), e);
});
