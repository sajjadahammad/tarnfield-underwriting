import { MockLanguageModelV4 } from "ai/test";
import type { RawExtraction } from "./extraction";

/**
 * A scripted stand-in for the LLM, for automated tests and UI work without an API key.
 * It uses pattern matching, not a model. provider.ts refuses to load it in production, and every
 * step it produces is logged as "test-double/test-double".
 */
type Msg = { role: string; content: unknown };
type Reply = { text: string } | { tool: string; input: unknown };
const usage = { inputTokens: { total: 0, noCache: 0, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 0, text: 0, reasoning: undefined } };

export const testDouble = () => new MockLanguageModelV4({
  modelId: "test-double",
  doGenerate: async (o) => {
    const msgs = o.prompt as Msg[];
    const system = String(msgs.find((m) => m.role === "system")?.content ?? "");
    const user = (msgs.find((m) => m.role === "user")?.content as { type: string; text?: string }[]).map((p) => p.text ?? "").join("");
    const results = msgs.filter((m) => m.role === "tool").flatMap((m) => m.content as { toolName: string; output: { value?: unknown } }[]);
    const r = system.includes("Extraction & SOV agent") ? extraction(user, results) : system.includes("Clearance agent") ? clearance(user, results) : system.includes("Completeness & Broker") ? completeness(user, results) : triage(user, results);
    return "tool" in r
      ? { content: [{ type: "tool-call" as const, toolCallId: `call-${results.length + 1}`, toolName: r.tool, input: JSON.stringify(r.input) }], finishReason: { unified: "tool-calls" as const, raw: undefined }, usage, warnings: [] }
      : { content: [{ type: "text" as const, text: r.text }], finishReason: { unified: "stop" as const, raw: undefined }, usage, warnings: [] };
  },
});
type Results = { toolName: string; output: { value?: unknown } }[];
const json = (v: unknown): Reply => ({ text: JSON.stringify(v) });
const iso = (s: string) => { const d = new Date(`${s} UTC`); return Number.isNaN(+d) ? s : d.toISOString().slice(0, 10); };
const digits = (s: string) => s.replace(/[^\d.]/g, "");

const LABELS: [string, RawExtraction["fields"][number]["key"], ((s: string) => string)?][] = [
  ["Named insured", "insured_name"], ["Mailing address", "mailing_address"], ["Year established", "year_established"], ["Annual revenue", "annual_revenue", digits], ["Industry", "industry"],
  ["Description of operations", "operations"], ["Brokerage", "broker_firm"], ["Contact", "broker_contact"], ["Policy start date", "policy_start_date", iso], ["Policy end date", "policy_end_date", iso],
  ["Total insured value", "application_tiv", digits], ["Special hazards", "special_hazards"], ["Total premium, 5 years", "total_premium_5yr", digits], ["Total incurred, 5 years", "total_incurred_5yr", digits],
];
const HEADERS: [RegExp, string][] = [
  [/^(loc.*|no\.?|#|site id)$/i, "location_no"], [/address|^street$/i, "address"], [/^city$/i, "city"], [/^(state|st)$/i, "state"], [/occupancy|^use$/i, "occupancy"], [/const/i, "construction"],
  [/built|^year$/i, "year_built"], [/sq|area|\bsf\b/i, "square_feet"], [/spr/i, "sprinklered"], [/total|^tiv$/i, "total_value"], [/^(building|bldg)/i, "building_value"], [/content|ff&e|bpp/i, "contents_value"], [/income|interruption|^bi/i, "bi_value"],
];

function extraction(user: string, results: Results): Reply {
  const docs = [...user.matchAll(/<document file="(.+?)" type="(.+?)" received="(\d+)">\n([\s\S]*?)\n<\/document>/g)].map((m) => ({ file: m[1], type: m[2], order: Number(m[3]), body: m[4] }));
  const out: RawExtraction = { fields: [], claims: [], schedules: [], locationUpdates: [], notes: "" };
  for (const d of docs.filter((x) => x.type === "pdf")) {
    let page = 1;
    for (const line of d.body.split("\n")) {
      const p = line.match(/^--- p\.(\d+) ---$/);
      if (p) { page = Number(p[1]); continue; }
      const src = { sourceFile: d.file, location: `p.${page}`, quote: line, confidence: 0.97 };
      const lab = LABELS.find(([l]) => line.startsWith(`${l}  `));
      if (lab && !out.fields.some((f) => f.key === lab[1])) {
        const v = line.slice(lab[0].length).trim();
        out.fields.push({ key: lab[1], value: lab[2] ? lab[2](v) : v, ...src });
        const st = lab[1] === "mailing_address" && v.match(/\b([A-Z]{2}) \d{5}/);
        if (st) out.fields.push({ key: "state", value: st[1], ...src });
      }
      const c = line.match(/^(\d{4}-\d{2}-\d{2}) {2}(.+?) {2}(Open|Closed) {2}\$[\d,]+ {2}\$[\d,]+ {2}\$([\d,]+)/);
      if (c) out.claims.push({ dateOfLoss: c[1], type: c[2], status: c[3], incurred: Number(digits(c[4])), ...src });
    }
  }
  const sov = docs.filter((x) => x.type === "xlsx").sort((a, b) => b.order - a.order)[0];
  if (!sov) return json(out);
  const [, sheet, n] = sov.body.match(/^--- sheet "(.+?)", (\d+) rows ---/)!;
  const count = Number(n);
  if (!results.length) return { tool: "read_sheet_rows", input: { sourceFile: sov.file, sheet, fromRow: Math.max(1, count - 2), toRow: count } };
  const rows = [...sov.body.matchAll(/^R(\d+) \| (.+)$/gm)].map((m) => ({ row: Number(m[1]), cells: m[2].split(" | ").map((c) => c.split(/=(.*)/s)) }));
  const head = rows.find((r) => r.cells.length >= 8)!;
  const hasTotal = JSON.stringify(results[0].output.value).includes("=TOTAL");
  const layout = {
    sourceFile: sov.file, sheet, headerRow: head.row, firstDataRow: head.row + 1, lastDataRow: hasTotal ? count - 1 : count, totalRow: hasTotal ? count : null, confidence: 0.98,
    columns: head.cells.flatMap(([column, label]) => { const f = HEADERS.find(([re]) => re.test(label.trim())); return f ? [{ field: f[1] as "address", column }] : []; }),
  };
  if (results.length === 1) return { tool: "check_schedule_layout", input: layout };
  out.schedules.push(layout);
  return json(out);
}

const objectIn = (user: string) => JSON.parse(user.slice(user.indexOf("{"))) as Record<string, unknown>;

function clearance(user: string, results: Results): Reply {
  const s = objectIn(user) as { insured: string; broker: string; state: string };
  if (!results.length) return { tool: "search_accounts", input: { name: s.insured, state: "" } };
  if (results.length === 1) return { tool: "search_submissions", input: { name: s.insured } };
  const acc = results[0].output.value as { id: string; name: string }[], subs = results[1].output.value as { id: string; brokerFirm: string }[];
  const rival = subs.filter((r) => r.brokerFirm !== s.broker);
  if (rival.length) return json({ status: "competing_broker", matchedAccountIds: [], matchedSubmissionIds: rival.map((r) => r.id), summary: `${rival[0].brokerFirm} submitted this insured first.`, recommendedAction: "Ask for a broker of record letter before releasing terms." });
  if (acc.length) return json({ status: "existing_account", matchedAccountIds: acc.map((a) => a.id), matchedSubmissionIds: [], summary: `Known account: ${acc[0].name}.`, recommendedAction: "Review the earlier policy before quoting." });
  return json({ status: "clear", matchedAccountIds: [], matchedSubmissionIds: [], summary: "No account or submission found for this insured.", recommendedAction: "No action needed." });
}

function completeness(user: string, results: Results): Reply {
  const s = objectIn(user) as { reference: string; insured: string; missing: { label: string; locations?: string[] }[] };
  const items = s.missing.map((m) => `- ${m.label}${m.locations ? `:\n${m.locations.map((l) => `  ${l}`).join("\n")}` : ""}`).join("\n");
  const body = `Hello,\n\nThank you for the submission for ${s.insured}. To pass it to an underwriter we still need:\n\n${items}\n\nPlease reply to this email so your answer is matched to the file. It goes to an underwriter as soon as we have these details.\n\nUnderwriting Operations, Tarnfield Commercial Insurance`;
  return results.length ? json({ subject: `Information needed: ${s.insured} [${s.reference}]`, body }) : { tool: "check_draft", input: { body } };
}

const CLASSES: [RegExp, string][] = [[/cold|refrigerat/i, "WHSE-COLD"], [/print/i, "PRINT"], [/furniture/i, "MFG-WOOD"], [/machin/i, "MFG-LIGHT"], [/hotel|lodging/i, "HOSP-HOTEL"], [/warehous|logistic/i, "WHSE-DRY"]];
function triage(user: string, results: Results): Reply {
  if (!results.length) return { tool: "run_rule_checks", input: {} };
  const s = JSON.parse(user.slice(user.indexOf("<submission>") + 12, user.indexOf("</submission>"))) as { insured: string; industry: string | null; operations: string | null; specialHazards: string | null };
  const text = `${s.industry} ${s.operations} ${s.specialHazards}`, ammonia = /ammonia/i.test(text);
  const rules = (results[0].output.value as { results: { outcome: string }[] }).results;
  const recommendation = ammonia || rules.some((r) => r.outcome === "decline") ? "decline" : rules.some((r) => r.outcome === "refer") ? "refer" : "quote";
  return json({
    industryClass: CLASSES.find(([re]) => re.test(text))?.[1] ?? "OTHER", industryReason: `Operations are described as ${s.industry ?? "unknown"}.`,
    hazards: ammonia ? [{ code: "AMMONIA", evidence: "The application names anhydrous ammonia refrigeration." }] : [], extraFindings: [], recommendation,
    summary: `${s.insured}: scripted test summary. This text comes from the test double, not a language model.`,
  });
}
