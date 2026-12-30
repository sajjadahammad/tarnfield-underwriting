import { TIER_LABEL, type Decision, type Role, type SubmissionStatus, type Tier } from "./types";

export const LEVEL: Partial<Record<Role, number>> = { underwriter: 1, senior_underwriter: 2, cuo: 3 };
export type AuthorityCheck = { allowed: boolean; reason: string; isOverride: boolean; resolvesReferral: boolean };

/** The Authority Matrix. The API enforces it and the decision bar shows it, from this one function. */
export function checkDecision(role: Role, decision: Decision, s: { status: SubmissionStatus; recommendation: Decision; requiredAuthority: Tier; complete: boolean }): AuthorityCheck {
  const level = LEVEL[role] ?? 0, need = LEVEL[s.requiredAuthority]!;
  const resolvesReferral = s.recommendation === "refer" && decision !== "refer" && level >= need;
  // Passing a file up because it is above your limit follows the matrix; it does not disagree with the agent.
  const authorityReferral = decision === "refer" && s.recommendation === "quote" && level < need;
  const isOverride = decision !== s.recommendation && !resolvesReferral && !authorityReferral;
  const no = (reason: string): AuthorityCheck => ({ allowed: false, reason, isOverride, resolvesReferral });
  if (!level) return no("Only an underwriter, senior underwriter or the CUO can decide.");
  if (["quoted", "declined"].includes(s.status)) return no("A final decision has already been recorded.");
  if (["received", "processing", "failed"].includes(s.status)) return no("The agents have not finished preparing this file.");
  if (s.status === "assistant_review") return no("An assistant still has to confirm flagged values.");
  if (decision === "quote" && !s.complete) return no("Required information is still missing, so this cannot be quoted yet.");
  if (decision === "quote" && level < need) return no(`This needs ${TIER_LABEL[s.requiredAuthority]} authority to quote. Refer it instead.`);
  if (decision === "refer" && role === "cuo") return no("The CUO is the final authority. Quote or decline.");
  return { allowed: true, reason: "Within your authority.", isOverride, resolvesReferral };
}
