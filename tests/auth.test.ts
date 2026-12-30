import assert from "node:assert/strict";
import { test } from "node:test";
import { safeNext } from "../src/lib/auth-client";
import { staffEmail } from "../src/lib/samples/definitions";

test("sign-in only returns people to this site", () => {
  assert.equal(safeNext("/submissions/1?tab=a"), "/submissions/1?tab=a");
  for (const v of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "javascript:alert(1)", "", undefined, "/login?next=/login"]) assert.equal(safeNext(v), "/inbox", String(v));
});
test("staff emails come from names", () => assert.equal(staffEmail("Priya Raman"), "priya.raman@tarnfield.example"));
