import { tool } from "ai";
import { z } from "zod";
import type { ToolCallLog } from "@/db/schema";
import type { PolicyAccount, PolicySubmission } from "@/lib/policy/client";
import { normalizeName } from "@/lib/policy/normalize";
import { field, type Clearance, type Extraction } from "@/lib/types";
import { logRules, runAgent, type AgentContext } from "./runtime";

const schema = z.object({
  status: z.enum(["clear", "existing_account", "competing_broker"]),
  matchedAccountIds: z.array(z.string()), matchedSubmissionIds: z.array(z.string()),
  summary: z.string(), recommendedAction: z.string(),
});
const OPEN = ["registered", "verified", "referred", "quoted"];

export async function clearanceAgent(ctx: AgentContext, s: { ref: string; insuredName: string; brokerFirm: string; receivedAt: Date }, x: Extraction): Promise<{ clearance: Clearance; policySystemId: string }> {
  const name = field(x, "insured_name")?.value ?? s.insuredName, broker = field(x, "broker_firm")?.value ?? s.brokerFirm, state = field(x, "state")?.value ?? "";
  const accounts = new Map<string, PolicyAccount>(), subs = new Map<string, PolicySubmission>();
  const own = (r: PolicySubmission) => r.externalRef === s.ref;
  const findAccounts = async (q: { name: string; state?: string }) => { const r = await ctx.policy.searchAccounts(q); r.forEach((a) => accounts.set(a.id, a)); return r; };
  const findSubs = async (q: { name: string }) => { const r = (await ctx.policy.searchSubmissions(q)).filter((a) => !own(a)); r.forEach((a) => subs.set(a.id, a)); return r; };

  const out = await runAgent(ctx, {
    agent: "clearance", schema, maxSteps: 6,
    prompt: `Clear this submission.\n${JSON.stringify({ reference: s.ref, insured: name, address: field(x, "mailing_address")?.value ?? null, state, broker, policyStart: field(x, "policy_start_date")?.value ?? null }, null, 2)}`,
    tools: {
      search_accounts: tool({ description: "GET /api/policy-system/accounts. Finds current and past accounts by insured name. Leave state empty to search every state.", inputSchema: z.object({ name: z.string(), state: z.string() }), execute: (q) => findAccounts({ name: q.name, state: q.state || undefined }) }),
      search_submissions: tool({ description: "GET /api/policy-system/submissions. Finds submissions from any broker by insured name.", inputSchema: z.object({ name: z.string() }), execute: findSubs }),
    },
  });

  // Exact-name check in code, so a duplicate is caught even if the agent searched badly.
  const started = performance.now(), log: ToolCallLog[] = [];
  const [a, b] = await Promise.all([findAccounts({ name }), findSubs({ name })]);
  log.push({ name: "GET /accounts", input: { name }, output: a, origin: "pipeline" }, { name: "GET /submissions", input: { name }, output: b, origin: "pipeline" });
  const same = (n: string) => normalizeName(n) === normalizeName(name);
  const rival = b.filter((r) => same(r.insuredName) && normalizeName(r.brokerFirm) !== normalizeName(broker) && OPEN.includes(r.status));
  const acct = a.filter((r) => same(r.name) && (!state || r.state === state));

  let status = out.status;
  let { summary, recommendedAction } = out;
  let accIds = out.matchedAccountIds.filter((id) => accounts.has(id)), subIds = out.matchedSubmissionIds.filter((id) => subs.has(id));
  if (rival.length && status !== "competing_broker") {
    status = "competing_broker"; summary = `${rival[0].brokerFirm} already has an open submission for this insured (${rival[0].id}). ${summary}`;
    recommendedAction = "Ask for a broker of record letter before any terms are released.";
  } else if (!rival.length && status === "clear" && acct.length) {
    status = "existing_account"; summary = `The policy system holds account ${acct[0].id} for this insured. ${summary}`;
  } else if (status === "competing_broker" && !subIds.length && !rival.length) {
    status = acct.length ? "existing_account" : "clear"; summary = "No open submission from another broker was found in the policy system.";
  }
  accIds = [...new Set([...accIds, ...acct.map((r) => r.id)])]; subIds = [...new Set([...subIds, ...rival.map((r) => r.id)])];

  // Record receipt, so the next broker to submit this insured is flagged. Figures stay unverified until a person syncs them.
  const rec: Parameters<typeof ctx.policy.upsertSubmission>[0] = { externalRef: s.ref, insuredName: name, state, brokerFirm: broker, effectiveDate: field(x, "policy_start_date")?.value ?? null, tiv: x.tiv, status: "registered", receivedAt: s.receivedAt.toISOString() };
  const saved = await ctx.policy.upsertSubmission(rec);
  log.push({ name: "POST /submissions", input: rec, output: saved, origin: "pipeline" });
  await logRules(ctx, "clearance", { output: `Exact-name check: ${acct.length} account(s), ${rival.length} competing submission(s). Receipt recorded as ${saved.id}.`, latencyMs: performance.now() - started, toolCalls: log });

  return {
    policySystemId: saved.id,
    clearance: {
      status, summary, recommendedAction,
      matchedAccounts: accIds.map((id) => accounts.get(id)!).map(({ id, name, state, status }) => ({ id, name, state, status })),
      matchedSubmissions: subIds.map((id) => subs.get(id)!).map(({ id, insuredName, brokerFirm, receivedAt, status }) => ({ id, insuredName, brokerFirm, receivedAt, status })),
    },
  };
}
