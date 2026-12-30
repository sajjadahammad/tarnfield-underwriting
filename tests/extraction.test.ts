import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCompleteness, draftGaps } from "../src/lib/agents/completeness";
import { assemble, readSchedule, verifySource } from "../src/lib/agents/extraction";
import { colIndex, colLetter, containsQuote, matchItems, parseCellRef } from "../src/lib/parsing/match";
import type { SourceDoc } from "../src/lib/parsing/types";
import { normalizeName } from "../src/lib/policy/normalize";
import { parseMoney } from "../src/lib/types";
import { extraction, fieldOf, locationOf } from "./helpers";

const cell = (v: string | number) => ({ v, w: typeof v === "number" ? `$${v.toLocaleString("en-US")}` : v });
const docs: SourceDoc[] = [
  { id: "a", filename: "App.pdf", receivedOrder: 1, parsed: { kind: "pdf", pages: [{ page: 1, text: "Named insured Acme Ltd" }, { page: 2, text: "Total insured value $41,900,000" }] } },
  { id: "s", filename: "S.xlsx", receivedOrder: 1, parsed: { kind: "xlsx", sheets: [{ name: "SOV", rows: [[cell("Loc"), cell("State"), cell("TIV")], [cell(1), cell("OH"), cell(20_000_000)], [cell(2), cell("IN"), cell(22_800_000)], [cell("Total"), null, cell(42_800_000)]] }] } },
];
const layout = { sourceFile: "S.xlsx", sheet: "SOV", headerRow: 1, firstDataRow: 2, lastDataRow: 4, totalRow: 4, columns: [{ field: "location_no" as const, column: "A" }, { field: "state" as const, column: "B" }, { field: "total_value" as const, column: "C" }], confidence: 0.9 };
const cite = (quote: string, location = "p.2") => ({ sourceFile: "App.pdf", location, quote, confidence: 0.9 });

test("quotes match across spacing and items, but never cut a number short", () => {
  assert.ok(containsQuote("Total  insured value: $41,900,000", "total insured value $41,900,000"));
  assert.equal(containsQuote("$41,900,000", "$41,900"), false);
  assert.equal(containsQuote("$41,900,000", "1,900,000"), false);
  assert.ok(containsQuote("Built 1999, sold 2004", "1999"));
  assert.ok(containsQuote("Paid $41,900,000. Then $41,900.", "$41,900"));
  assert.deepEqual(matchItems(["Named insured", "Acme", "Ltd", "Ohio"], "Acme Ltd"), [1, 2]);
});
test("cell references round-trip", () => {
  for (const i of [0, 25, 26, 51, 701, 702]) assert.equal(colIndex(colLetter(i)), i);
  assert.deepEqual(parseCellRef("My Sheet!R14:F"), { sheet: "My Sheet", row: 14, col: 5 });
  assert.deepEqual(parseCellRef("SOV!F14"), { sheet: "SOV", row: 14, col: 5 });
});
test("a quote on another page has its page corrected; an invented quote is not verified", () => {
  assert.deepEqual([verifySource(docs, cite("Total insured value $41,900,000", "p.1"))].map((p) => [p.location, p.verified]), [["p.2", true]]);
  assert.equal(verifySource(docs, cite("Total insured value $99,000,000")).verified, false);
  assert.equal(verifySource(docs, { ...cite("Acme"), sourceFile: "Nope.pdf" }).documentId, null);
});
test("the schedule is read from cells, and its total row is not counted as a location", () => {
  const r = readSchedule(docs, layout);
  assert.equal(r.locations.length, 2);
  assert.equal(r.computedTotal, 42_800_000);
  assert.equal(r.locations[1].cells.total_value!.location, "SOV!R3:C");
});
test("a real quote beside the wrong figure is not verified, and TIV differences are flagged", () => {
  const raw = (value: string) => assemble(docs, { fields: [{ key: "application_tiv", value, ...cite("Total insured value $41,900,000") }], claims: [], schedules: [layout], locationUpdates: [], notes: "" });
  const good = raw("41900000"), wrong = raw("49100000");
  assert.equal(good.fields[0].verified, true);
  assert.equal(wrong.fields[0].verified, false);
  assert.equal(good.tiv, 42_800_000);
  assert.equal(good.discrepancies[0].id, "tiv-application-vs-sov");
});
test("missing location values are listed by address, and the draft must ask for them", () => {
  const full = checkCompleteness(extraction());
  assert.equal(full.complete, true);
  const c = checkCompleteness(extraction({ locations: [locationOf(1, 5e6), locationOf(2, 5e6, { year_built: "TBD" })] }));
  assert.deepEqual(c.missing.map((m) => m.id), ["location.year_built"]);
  assert.ok(draftGaps("Please send the schedule.", c.missing).length >= 2);
  assert.deepEqual(draftGaps(`We need the ${c.missing[0].label} for 2 Mill St.`, c.missing), []);
});
test("unverified values are held for an assistant until corrected", () => {
  const bad = fieldOf("industry", "Warehousing", { verified: false });
  assert.equal(checkCompleteness(extraction({ extra: [bad] })).reviewFlags.length, 1);
  assert.equal(checkCompleteness(extraction({ extra: [{ ...bad, correction: { originalValue: "x", by: "Bea", at: "", reason: "" } }] })).reviewFlags.length, 0);
});
test("company names and money are normalised", () => {
  assert.equal(normalizeName("Tolland Furniture Co."), normalizeName("The Tolland Furniture Company"));
  assert.notEqual(normalizeName("Tolland Furniture"), normalizeName("Holland Furniture"));
  assert.equal(parseMoney("$1,250,000"), 1_250_000);
  assert.equal(parseMoney("$1.2 million"), 1_200_000);
  assert.equal(parseMoney("n/a"), null);
});
