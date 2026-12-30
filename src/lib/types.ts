import { z } from "zod";

// ---------- Roles and authority ----------
export const ROLES = ["assistant", "underwriter", "senior_underwriter", "cuo", "compliance"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = {
  assistant: "Assistant", underwriter: "Underwriter", senior_underwriter: "Senior UW", cuo: "CUO", compliance: "Compliance",
};
export type Tier = "underwriter" | "senior_underwriter" | "cuo";
export const TIER_LABEL: Record<Tier, string> = { underwriter: "Underwriter", senior_underwriter: "Senior UW", cuo: "CUO" };

export const DECISIONS = ["quote", "decline", "refer"] as const;
export type Decision = (typeof DECISIONS)[number];
export const DECISION_LABEL: Record<Decision, string> = { quote: "Quote", decline: "Decline", refer: "Refer" };

export const OVERRIDE_CATEGORIES = [
  { id: "guide_exception_accepted", label: "Guide exception accepted with mitigation" },
  { id: "risk_improvement_agreed", label: "Risk improvement agreed with insured" },
  { id: "additional_information", label: "Information not available to the agents" },
  { id: "agent_error", label: "Agent misread or misapplied the guide" },
  { id: "portfolio_or_pricing", label: "Portfolio, capacity or pricing reason" },
  { id: "broker_relationship", label: "Broker or clearance reason" },
] as const;
export type OverrideCategory = (typeof OVERRIDE_CATEGORIES)[number]["id"];

// ---------- Submission lifecycle ----------
export const STATUSES = ["received", "processing", "failed", "incomplete", "awaiting_broker", "assistant_review", "ready", "referred", "quoted", "declined"] as const;
export type SubmissionStatus = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  received: "Not yet read", processing: "Agents working", failed: "Agent run failed", incomplete: "Missing info",
  awaiting_broker: "Awaiting broker", assistant_review: "Assistant check", ready: "Ready for decision",
  referred: "Referred", quoted: "Quoted", declined: "Declined",
};
export const CLOSED_STATUSES: SubmissionStatus[] = ["quoted", "declined"];

// ---------- Provenance ----------
export type Provenance = {
  sourceFile: string;
  /** Resolved server-side; null when the cited file does not exist. */
  documentId: string | null;
  /** Canonical: `p.2`, `SOV!R14:F`, or `email`. */
  location: string;
  quote: string;
  confidence: number;
  /** True only when code found the quote at the cited location. */
  verified: boolean;
};

export const FIELD_KEYS = [
  "insured_name", "mailing_address", "state", "industry", "operations", "year_established", "annual_revenue",
  "broker_firm", "broker_contact", "policy_start_date", "policy_end_date", "application_tiv", "special_hazards",
  "loss_period_years", "total_incurred_5yr", "total_premium_5yr",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
export const FIELD_LABEL: Record<FieldKey, string> = {
  insured_name: "Named insured", mailing_address: "Mailing address", state: "Domicile state", industry: "Industry",
  operations: "Operations", year_established: "Year established", annual_revenue: "Annual revenue", broker_firm: "Broker",
  broker_contact: "Broker contact", policy_start_date: "Policy start date", policy_end_date: "Policy end date",
  application_tiv: "TIV stated on application", special_hazards: "Special hazards", loss_period_years: "Loss history period (years)",
  total_incurred_5yr: "Total incurred, 5 years", total_premium_5yr: "Total premium, 5 years",
};
export const MONEY_FIELDS: FieldKey[] = ["annual_revenue", "application_tiv", "total_incurred_5yr", "total_premium_5yr"];

export type ExtractedField = Provenance & {
  key: FieldKey;
  value: string;
  correction?: { originalValue: string; by: string; at: string; reason: string };
};

export const LOCATION_FIELDS = [
  "location_no", "address", "city", "state", "occupancy", "construction", "year_built", "square_feet", "sprinklered",
  "building_value", "contents_value", "bi_value", "total_value",
] as const;
export type LocationField = (typeof LOCATION_FIELDS)[number];
export const LOCATION_FIELD_LABEL: Record<LocationField, string> = {
  location_no: "Loc", address: "Address", city: "City", state: "State", occupancy: "Occupancy", construction: "Construction",
  year_built: "Year built", square_feet: "Sq ft", sprinklered: "Sprinklered", building_value: "Building", contents_value: "Contents",
  bi_value: "Business income", total_value: "TIV",
};
export type LocationCell = Provenance & { value: string | number | null };
export type SovLocation = { index: number; cells: Partial<Record<LocationField, LocationCell>>; tiv: number };

export type Claim = Provenance & { dateOfLoss: string; type: string; status: string; incurred: number };

export type Discrepancy = {
  id: string; severity: "info" | "warning" | "material"; title: string; detail: string;
  sources: Provenance[];
};

export type Extraction = {
  fields: ExtractedField[];
  locations: SovLocation[];
  claims: Claim[];
  sov: { sourceFile: string; sheet: string; statedTotal: LocationCell | null; computedTotal: number } | null;
  tiv: number | null;
  discrepancies: Discrepancy[];
  notes: string;
};

export type ClearanceStatus = "clear" | "existing_account" | "competing_broker";
export type Clearance = {
  status: ClearanceStatus; summary: string;
  matchedAccounts: { id: string; name: string; state: string; status: string }[];
  matchedSubmissions: { id: string; insuredName: string; brokerFirm: string; receivedAt: string; status: string }[];
  recommendedAction: string;
};

export type MissingItem = { id: string; label: string; detail: string; locations?: string[] };
export type Completeness = { complete: boolean; checked: number; missing: MissingItem[]; reviewFlags: string[] };

export type Finding = {
  sectionId: string; title: string; page: number; outcome: "pass" | "refer" | "decline";
  explanation: string; source: "rule" | "agent";
};
export type Triage = {
  recommendation: Decision; requiredAuthority: Tier; authorityReason: string; summary: string;
  industryClass: string; findings: Finding[]; guideVersion: string;
  /** Set when the rule engine changed what the model proposed. */
  guardrail: string | null;
  agentProposed: Decision;
};

export const money = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
export const moneyShort = (n: number | null | undefined) =>
  n == null ? "—" : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${n}`;
export const parseMoney = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").trim();
  const m = s.match(/-?\$?\s*([\d,]+(?:\.\d+)?)\s*(million|mm|m|k|thousand)?\b/i);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  const unit = (m[2] ?? "").toLowerCase();
  return n * (unit.startsWith("m") ? 1e6 : unit === "k" || unit === "thousand" ? 1e3 : 1);
};
export const field = (x: Extraction | null | undefined, key: FieldKey) => x?.fields.find((f) => f.key === key);

export const decisionInput = z.object({
  decision: z.enum(DECISIONS),
  rationale: z.string().trim().min(15, "Write a rationale of at least 15 characters.").max(4000),
  overrideCategory: z.enum(OVERRIDE_CATEGORIES.map((c) => c.id) as [OverrideCategory, ...OverrideCategory[]]).nullish(),
});
