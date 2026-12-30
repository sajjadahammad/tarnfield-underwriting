import { tool } from "ai";
import { z } from "zod";
import type { SourceDoc } from "@/lib/parsing/types";
import { squash } from "@/lib/parsing/match";
import { FIELD_LABEL, field, LOCATION_FIELD_LABEL, type Completeness, type Extraction, type FieldKey, type LocationField, type MissingItem } from "@/lib/types";
import { logRules, runAgent, type AgentContext } from "./runtime";

const REQUIRED: FieldKey[] = ["insured_name", "mailing_address", "industry", "operations", "policy_start_date"];
const REQUIRED_LOC: LocationField[] = ["address", "state", "occupancy", "construction", "year_built", "square_feet", "sprinklered"];
export const REVIEW_BELOW = 0.75;

export function checkCompleteness(x: Extraction): Completeness {
  const missing: MissingItem[] = [];
  let checked = 0;
  for (const k of REQUIRED) { checked++; if (!field(x, k)?.value) missing.push({ id: `field.${k}`, label: FIELD_LABEL[k], detail: `${FIELD_LABEL[k]} was not found in any document.` }); }
  checked++;
  if (!x.locations.length) missing.push({ id: "doc.schedule", label: "Schedule of values", detail: "No schedule with location values was supplied." });
  for (const k of REQUIRED_LOC) {
    if (!x.locations.length) break;
    checked += x.locations.length;
    const gaps = x.locations.filter((l) => { const v = l.cells[k]?.value; return v == null || String(v).trim() === "" || /^(n\/?a|tbd|unknown|\?)$/i.test(String(v).trim()); });
    if (gaps.length) missing.push({
      id: `location.${k}`, label: LOCATION_FIELD_LABEL[k], detail: `${LOCATION_FIELD_LABEL[k]} is missing for ${gaps.length} of ${x.locations.length} locations.`,
      locations: gaps.map((l) => `Loc ${l.cells.location_no?.value ?? l.index}: ${[l.cells.address?.value, l.cells.city?.value, l.cells.state?.value].filter(Boolean).join(", ") || "address not given"}`),
    });
  }
  checked++;
  const noValue = x.locations.filter((l) => !l.tiv);
  if (noValue.length) missing.push({ id: "location.total_value", label: "Insured values", detail: `Insured values are missing for ${noValue.length} location(s).`, locations: noValue.map((l) => `Loc ${l.cells.location_no?.value ?? l.index}: ${l.cells.address?.value ?? "address not given"}`) });
  checked++;
  if (!x.claims.length && !field(x, "total_incurred_5yr") && !field(x, "loss_period_years")) missing.push({ id: "doc.loss_runs", label: "Loss runs", detail: "Five years of loss runs, or a signed no-loss statement, were not supplied." });

  const reviewFlags = [
    ...x.fields.filter((f) => !f.correction && (!f.verified || f.confidence < REVIEW_BELOW)).map((f) => `${FIELD_LABEL[f.key]}: ${f.verified ? "low confidence" : "quote not found in the source"}`),
    ...x.claims.filter((c) => !c.verified).map((c) => `Claim ${c.dateOfLoss}: quote not found in the source`),
  ];
  return { complete: missing.length === 0, checked, missing, reviewFlags };
}

/** Lists missing items the draft forgot to ask for. */
export function draftGaps(body: string, missing: MissingItem[]): string[] {
  const hay = squash(body);
  return missing.flatMap((m) => {
    const gaps: string[] = [];
    if (!hay.includes(squash(m.label))) gaps.push(`Does not mention "${m.label}".`);
    if (m.locations && m.locations.length <= 12) for (const l of m.locations) { const street = l.split(": ")[1]?.split(",")[0] ?? ""; if (street && !hay.includes(squash(street))) gaps.push(`Does not name ${l}.`); }
    return gaps;
  });
}

const schema = z.object({ subject: z.string(), body: z.string() });
export type Draft = { subject: string; body: string };

export async function completenessAgent(ctx: AgentContext, s: { ref: string; insuredName: string; brokerFirm: string }, x: Extraction, docs: SourceDoc[]): Promise<{ completeness: Completeness; draft: Draft | null }> {
  const started = performance.now();
  const completeness = checkCompleteness(x);
  await logRules(ctx, "completeness", {
    latencyMs: performance.now() - started, output: completeness.complete ? `All ${completeness.checked} required items are present. No broker email is needed.` : `${completeness.missing.length} required item(s) missing.`,
    toolCalls: [{ name: "check_required_fields", input: { items: completeness.checked }, output: completeness, origin: "pipeline" }],
  });
  if (completeness.complete) return { completeness, draft: null };

  const contact = field(x, "broker_contact")?.value ?? null;
  const out = await runAgent(ctx, {
    agent: "completeness", schema, maxSteps: 5,
    prompt: `Write the missing-information request.\n${JSON.stringify({ reference: s.ref, insured: field(x, "insured_name")?.value ?? s.insuredName, brokerFirm: s.brokerFirm, brokerContact: contact, policyStart: field(x, "policy_start_date")?.value ?? null, documentsReceived: docs.map((d) => d.filename), missing: completeness.missing }, null, 2)}`,
    tools: { check_draft: tool({ description: "Checks that a draft body asks for every missing item. Returns the problems to fix.", inputSchema: z.object({ body: z.string() }), execute: async ({ body }) => ({ problems: draftGaps(body, completeness.missing), words: body.split(/\s+/).length }) }) },
  });
  let body = out.body.trim();
  if (draftGaps(body, completeness.missing).length)
    body += `\n\nFor reference, the items we need are:\n${completeness.missing.map((m) => `- ${m.label}${m.locations ? `\n${m.locations.map((l) => `    ${l}`).join("\n")}` : ""}`).join("\n")}`;
  const subject = out.subject.includes(s.ref) ? out.subject : `${out.subject} [${s.ref}]`;
  return { completeness, draft: { subject, body } };
}
