import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { trimOverrun, verifyClaim } from "../src/lib/agents/extraction";
import { readingOrder } from "../src/lib/parsing/match";
import { parseDocument } from "../src/lib/parsing/parse";
import type { SourceDoc } from "../src/lib/parsing/types";
import { SAMPLES } from "../src/lib/samples/definitions";

const doc = (text: string): SourceDoc[] => [{ id: "d", filename: "L.pdf", receivedOrder: 1, parsed: { kind: "pdf", pages: [{ page: 1, text }] } }];
const at = (y: number, ...parts: [number, string][]) => parts.map(([x, s]) => ({ x, y, s }));
const read = (...lines: ReturnType<typeof at>[]) => readingOrder(lines.flat()).map((l) => l.map((c) => c.map((i) => i.s).join(" ")));
const claim = { dateOfLoss: "2022-10-05", type: "Equipment breakdown", status: "Closed", incurred: 27600, sourceFile: "L.pdf", location: "p.1", quote: "Incurred  $27,600", confidence: 1 };

test("wrapped words return to their cell, and real rows stay apart", () => {
  const row = at(100, [10, "2022-10-05"], [80, "Equipment"], [150, "Closed"], [200, "$27,600"]);
  assert.deepEqual(read(row, at(88, [80, "breakdown"])), [["2022-10-05", "Equipment breakdown", "Closed", "$27,600"]]);
  assert.equal(read(row, at(88, [10, "Lakeshore"])).length, 2, "first column starts a row");
  assert.equal(read(row, at(88, [200, "$900"])).length, 2, "figures are a row of their own");
  assert.equal(read(row, at(40, [80, "breakdown"])).length, 2, "too far below");
  assert.equal(read(at(100, [10, "Label"], [80, "Long value"]), at(88, [80, "goes on"])).length, 2, "form lines are not tables");
});
test("a claim cites its own row, found by date and amount", () => {
  const row = "2022-10-05  Equipment breakdown  Closed  $27,600  $0  $27,600  CNC spindle failure", v = verifyClaim(doc(`Total incurred, 5 years  $27,600\n${row}`), claim);
  assert.deepEqual([v.verified, v.quote, v.location], [true, row, "p.1"]);
  assert.equal(verifyClaim(doc(row.replaceAll("$27,600", "$41,000")), claim).verified, false, "wrong amount");
  assert.equal(verifyClaim(doc(row.replace("2022-10-05", "2023-01-01")), claim).verified, false, "wrong date");
  assert.equal(verifyClaim(doc(`${row}\n${row}`), claim).verified, false, "two matching rows are left for a person");
  assert.equal(verifyClaim(doc(row), { ...claim, incurred: 5, quote: "CNC spindle failure" }).verified, false, "a real quote without the amount is not proof");
});
test("a value stops where the next labelled line starts", () => {
  const d = doc("Special hazards  Hot work with fire watch.\nSprinkler protection  All buildings fully sprinklered\nFire alarm  Central station monitored");
  assert.equal(trimOverrun(d, "L.pdf", "Hot work with fire watch. Sprinkler protection All buildings fully sprinklered. Fire alarm Central station monitored."), "Hot work with fire watch.");
  assert.equal(trimOverrun(d, "L.pdf", "Hot work with fire watch."), "Hot work with fire watch.");
  assert.equal(trimOverrun(d, "L.pdf", "Fire alarm  Central station monitored"), "Fire alarm  Central station monitored");
});
test("every claim in every sample loss run can be found in its own row, with its full cause", async () => {
  for (const s of SAMPLES) {
    const f = s.files.lossRuns, { parsed } = await parseDocument(f, new Uint8Array(readFileSync(`public/samples/${s.folder}/${f}`))), docs: SourceDoc[] = [{ id: "d", filename: f, receivedOrder: 1, parsed }];
    for (const c of s.claims) {
      const v = verifyClaim(docs, { ...claim, dateOfLoss: c.date, type: c.type, incurred: c.paid + c.reserved, sourceFile: f, quote: "not in the file" });
      assert.ok(v.verified && v.quote.includes(c.type), `${s.key} ${c.date} ${c.type}: ${v.quote}`);
    }
  }
});
