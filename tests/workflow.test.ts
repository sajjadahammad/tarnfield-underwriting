import assert from "node:assert/strict";
import { test } from "node:test";
import { eventLabel, nextFile, nextStep } from "../src/lib/workflow";

const file = { id: "a", days: 30, status: "ready" as const, pendingDraft: false, authority: "underwriter" as const, assignedTo: "claire", underwriter: "Claire" };
const claire = { id: "claire", role: "underwriter" as const }, priya = { id: "priya", role: "assistant" as const };

test("a ready file waits for the person it is assigned to, and nobody else", () => {
  assert.equal(nextStep(file, claire)?.mine, true);
  assert.equal(nextStep(file, { id: "raj", role: "underwriter" })?.mine, false);
  assert.equal(nextStep(file, priya)?.mine, false);
  assert.equal(nextStep({ ...file, authority: "cuo" }, claire)?.mine, false, "above their authority");
});
test("intake work waits for an assistant", () => {
  for (const [status, pendingDraft, kind] of [["received", false, "run"], ["failed", false, "run"], ["incomplete", true, "email"], ["incomplete", false, "run"], ["assistant_review", false, "review"]] as const) {
    const f = { ...file, status, pendingDraft };
    assert.equal(nextStep(f, priya)?.kind, kind); assert.equal(nextStep(f, priya)?.mine, true); assert.equal(nextStep(f, claire)?.mine, false);
  }
});
test("nobody is asked to act while the agents or the broker have the file, or once it is decided", () => {
  for (const status of ["processing", "awaiting_broker"] as const) assert.equal(nextStep({ ...file, status }, priya)?.mine, false);
  for (const status of ["quoted", "declined"] as const) assert.equal(nextStep({ ...file, status }, claire), null);
});
test("the next file is the most urgent one waiting for you, other than the open one", () => {
  const rows = [file, { ...file, id: "b", days: 5 }, { ...file, id: "c", days: 9 }, { ...file, id: "d", days: 1, assignedTo: "raj" }];
  assert.equal(nextFile(rows, claire)?.id, "b"); assert.equal(nextFile(rows, claire, "b")?.id, "c"); assert.equal(nextFile([file], claire, "a"), null);
});
test("activity reads as plain words, including codes added later", () => {
  assert.equal(eventLabel("decision.refer"), "Referred"); assert.equal(eventLabel("some.new_event"), "Some new event");
});
