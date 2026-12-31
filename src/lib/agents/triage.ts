import { tool } from "ai";
import { z } from "zod";
import { evaluateRules, requiredAuthority, resolveOutcome, ruledSections } from "@/lib/guide/evaluate";
import type { Guide } from "@/lib/guide/types";
import { DECISION_LABEL, field, type Completeness, type Extraction, type Finding, type Triage } from "@/lib/types";
import { runAgent, type AgentContext } from "./runtime";

export const triageSchema = z.object({
  industryClass: z.string().describe("A class code from the guide"), industryReason: z.string(),
  hazards: z.array(z.object({ code: z.string().describe("A hazard code from the guide"), evidence: z.string() })),
  extraFindings: z.array(z.object({ sectionId: z.string(), explanation: z.string() })),
  recommendation: z.enum(["quote", "decline", "refer"]), summary: z.string(),
});
type Raw = z.infer<typeof triageSchema>;

/** Combines the agent's judgement with the rule results. The guide decides what each class or hazard means. */
export function settle(raw: Raw, rules: Finding[], x: Extraction, g: Guide): Triage {
  const sec = (id: string) => g.sections.find((s) => s.id === id);
  const make = (id: string, outcome: Finding["outcome"], explanation: string): Finding => ({ sectionId: id, title: sec(id)!.title, page: sec(id)!.page, outcome, explanation, source: "agent" });
  const ind = g.rules.industries.find((i) => i.code === raw.industryClass) ?? g.rules.industries.find((i) => i.code === "OTHER")!;
  const agent: Finding[] = [make(ind.sectionId, ind.appetite === "excluded" ? "decline" : ind.appetite === "refer" ? "refer" : "pass", `${ind.name} (${ind.appetite}). ${raw.industryReason}`)];
  for (const h of raw.hazards) {
    const def = g.rules.hazards.find((d) => d.code === h.code);
    if (def) agent.push(make(def.sectionId, def.appetite === "excluded" ? "decline" : "refer", `${def.name}. ${h.evidence}`));
  }
  if (!agent.some((f) => f.sectionId === "3.1")) agent.push(make("3.1", "pass", "No excluded hazard found in the application, schedule or covering note."));
  // Code has the last word on every section it tests, whether that section failed or passed.
  const ruled = new Set([...ruledSections(g), ...g.rules.industries.map((i) => i.sectionId), "3.1", "8.1", "8.2"]);
  for (const f of raw.extraFindings) if (sec(f.sectionId) && !ruled.has(f.sectionId)) agent.push(make(f.sectionId, "refer", f.explanation));

  const rank = { decline: 0, refer: 1, pass: 2 };
  const findings = [...agent, ...rules].sort((a, b) => rank[a.outcome] - rank[b.outcome]);
  const recommendation = resolveOutcome(findings);
  const auth = requiredAuthority(x.tiv ?? 0, recommendation, g);
  const agreed = raw.recommendation === recommendation, decisive = findings.filter((f) => f.outcome === (recommendation === "decline" ? "decline" : "refer"));
  // A summary that argues for another recommendation would mislead, so it is replaced by the findings that decided this one.
  const summary = agreed ? raw.summary : `${ind.name}. ${DECISION_LABEL[recommendation]}: ${decisive.length ? decisive.map((f) => `${f.explanation.trim()} (section ${f.sectionId})`).join(" ") : "no excluded or referral result was found in the guide."}`;
  return {
    recommendation, agentProposed: raw.recommendation, requiredAuthority: auth.tier, authorityReason: auth.reason, summary, industryClass: ind.code, findings, guideVersion: g.version,
    guardrail: agreed ? null : `The agent proposed ${DECISION_LABEL[raw.recommendation]}. The guide's rules give ${DECISION_LABEL[recommendation]}, so that is what is shown.`,
  };
}

export async function triageAgent(ctx: AgentContext, x: Extraction, c: Completeness): Promise<Triage> {
  const g = ctx.guide, rules = evaluateRules(x, g), results = rules.map(({ sectionId, outcome, explanation }) => ({ sectionId, outcome, explanation }));
  const val = (k: Parameters<typeof field>[1]) => field(x, k)?.value ?? null;
  const raw = await runAgent(ctx, {
    agent: "triage", schema: triageSchema, maxSteps: 6,
    prompt: `<appetite_guide version="${g.version}">\n${g.sections.map((s) => `## ${s.id} ${s.title} (page ${s.page})\n${s.body.join("\n")}${s.table ? `\n${[s.table.headers, ...s.table.rows].map((r) => r.join(" | ")).join("\n")}` : ""}`).join("\n\n")}\n</appetite_guide>\n\n<submission>\n${JSON.stringify({
      insured: val("insured_name"), industry: val("industry"), operations: val("operations"), specialHazards: val("special_hazards"), yearEstablished: val("year_established"), tiv: x.tiv,
      locations: x.locations.slice(0, 60).map((l) => ({ no: l.cells.location_no?.value ?? l.index, state: l.cells.state?.value, occupancy: l.cells.occupancy?.value, construction: l.cells.construction?.value, yearBuilt: l.cells.year_built?.value, sprinklered: l.cells.sprinklered?.value, tiv: l.tiv })),
      claims: x.claims.map((k) => ({ date: k.dateOfLoss, type: k.type, incurred: k.incurred })), missingInformation: c.missing.map((m) => m.label), extractionNotes: x.notes,
    }, null, 1)}\n</submission>\n\n<rule_results note="Final. Any other section tested by code passed.">\n${JSON.stringify(results, null, 1)}\n</rule_results>`,
    tools: {
      run_rule_checks: tool({ description: "Runs every guide rule that code can test, and returns the result with its section.", inputSchema: z.object({}), execute: async () => ({ results }) }),
      check_authority: tool({ description: "Returns who may decide, given a recommendation.", inputSchema: z.object({ recommendation: z.enum(["quote", "decline", "refer"]) }), execute: async ({ recommendation }) => requiredAuthority(x.tiv ?? 0, recommendation, g) }),
    },
  });
  return settle(raw, rules, x, g);
}
