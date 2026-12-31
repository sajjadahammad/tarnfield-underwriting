import { sql } from "drizzle-orm";
import { bigint, bigserial, boolean, customType, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Clearance, Completeness, Decision, Extraction, Role, SubmissionStatus, Tier, Triage } from "@/lib/types";
import type { ParsedDoc } from "@/lib/parsing/types";
import type { Guide } from "@/lib/guide/types";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();

export const users = pgTable("users", {
  id: text("id").primaryKey(), name: text("name").notNull(), role: text("role").$type<Role>().notNull(),
  specialties: jsonb("specialties").$type<string[]>().notNull().default([]),
  email: text("email").unique(), emailVerified: boolean("email_verified").notNull().default(false), image: text("image"),
  active: boolean("active").notNull().default(true), createdAt: createdAt(), updatedAt: at("updated_at").notNull().defaultNow(),
});

/** Better Auth's own tables. Property names must match its model fields. */
export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), token: text("token").notNull().unique(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(), ipAddress: text("ip_address"), userAgent: text("user_agent"), createdAt: createdAt(), updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);
export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: at("access_token_expires_at"), refreshTokenExpiresAt: at("refresh_token_expires_at"),
  scope: text("scope"), password: text("password"), createdAt: createdAt(), updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("accounts_provider_user_idx").on(t.providerId, t.userId)]);
export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: at("expires_at").notNull(), createdAt: createdAt(), updatedAt: at("updated_at").notNull().defaultNow(),
});
export const rateLimits = pgTable("rate_limits", { id: text("id").primaryKey(), key: text("key").notNull().unique(), count: integer("count").notNull(), lastRequest: bigint("last_request", { mode: "number" }).notNull() });

export const submissions = pgTable("submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ref: text("ref").notNull().unique(),
  status: text("status").$type<SubmissionStatus>().notNull().default("received"),
  insuredName: text("insured_name").notNull(),
  brokerFirm: text("broker_firm").notNull(),
  brokerEmail: text("broker_email").notNull(),
  policyStartDate: text("policy_start_date"),
  tiv: doublePrecision("tiv"),
  extraction: jsonb("extraction").$type<Extraction>(),
  clearance: jsonb("clearance").$type<Clearance>(),
  completeness: jsonb("completeness").$type<Completeness>(),
  triage: jsonb("triage").$type<Triage>(),
  authorityTier: text("authority_tier").$type<Tier>(),
  assignedTo: text("assigned_to").references(() => users.id),
  policySystemId: text("policy_system_id"),
  syncedAt: at("synced_at"),
  sampleKey: text("sample_key"),
  receivedAt: at("received_at").notNull().defaultNow(),
  readyAt: at("ready_at"),
  decidedAt: at("decided_at"),
}, (t) => [index("submissions_status_idx").on(t.status)]);

export const emails = pgTable("emails", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id),
  direction: text("direction").$type<"inbound" | "outbound">().notNull(),
  status: text("status").$type<"received" | "pending_approval" | "sent" | "superseded">().notNull(),
  messageId: text("message_id").notNull().unique(),
  inReplyTo: text("in_reply_to"),
  fromAddress: text("from_address").notNull(), toAddress: text("to_address").notNull(),
  subject: text("subject").notNull(), body: text("body").notNull(),
  /** The agent's original wording, kept so audit can see what the assistant changed. */
  draftBody: text("draft_body"),
  approvedBy: text("approved_by"), matchedBy: text("matched_by"),
  sentAt: at("sent_at").notNull().defaultNow(),
}, (t) => [index("emails_submission_idx").on(t.submissionId)]);

export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id),
  emailId: uuid("email_id").references(() => emails.id),
  filename: text("filename").notNull(), mime: text("mime").notNull(), size: integer("size").notNull(),
  sha256: text("sha256").notNull(), bytes: bytea("bytes").notNull(),
  parsed: jsonb("parsed").$type<ParsedDoc>().notNull(),
  createdAt: createdAt(),
}, (t) => [index("documents_submission_idx").on(t.submissionId)]);

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  submissionId: uuid("submission_id").references(() => submissions.id),
  evalRunId: uuid("eval_run_id"),
  trigger: text("trigger").notNull(),
  /** True when the person who started it used their own provider key. */
  ownKey: boolean("own_key").notNull().default(false),
  status: text("status").$type<"running" | "completed" | "failed">().notNull().default("running"),
  error: text("error"), startedAt: at("started_at").notNull().defaultNow(), finishedAt: at("finished_at"),
}, (t) => [index("agent_runs_submission_idx").on(t.submissionId)]);

export type ToolCallLog = { name: string; input: unknown; output: unknown; origin: "model" | "pipeline" };
export type TokenUsage = { inputTokens: number; outputTokens: number; totalTokens: number };

export const agentSteps = pgTable("agent_steps", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  runId: uuid("run_id").notNull().references(() => agentRuns.id),
  agent: text("agent").notNull(), stepNumber: integer("step_number").notNull(),
  kind: text("kind").$type<"llm" | "rules">().notNull(),
  modelId: text("model_id").notNull(), promptVersion: text("prompt_version").notNull(),
  appetiteGuideVersion: text("appetite_guide_version").notNull(),
  toolCalls: jsonb("tool_calls").$type<ToolCallLog[]>().notNull().default([]),
  latencyMs: integer("latency_ms").notNull(), tokenUsage: jsonb("token_usage").$type<TokenUsage>().notNull(),
  finishReason: text("finish_reason"), output: text("output"), error: text("error"), createdAt: createdAt(),
}, (t) => [index("agent_steps_run_idx").on(t.runId)]);

export const auditRecords = pgTable("audit_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  seq: bigserial("seq", { mode: "number" }).notNull(),
  submissionId: uuid("submission_id").notNull().references(() => submissions.id),
  submissionRef: text("submission_ref").notNull(), insuredName: text("insured_name").notNull(),
  recommendation: text("recommendation").$type<Decision>().notNull(),
  decision: text("decision").$type<Decision>().notNull(),
  decidedBy: text("decided_by").notNull(), decidedRole: text("decided_role").$type<Role>().notNull(),
  rationale: text("rationale").notNull(), isOverride: boolean("is_override").notNull(), overrideCategory: text("override_category"),
  snapshot: jsonb("snapshot").notNull(),
  hash: text("hash").notNull(), previousHash: text("previous_hash"),
  retainUntil: at("retain_until").notNull(), createdAt: createdAt(),
}, (t) => [index("audit_records_submission_idx").on(t.submissionId)]);

export const auditEvents = pgTable("audit_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  submissionId: uuid("submission_id"),
  actor: text("actor").notNull(), role: text("role").notNull(), action: text("action").notNull(),
  detail: jsonb("detail").notNull().default(sql`'{}'::jsonb`), createdAt: createdAt(),
}, (t) => [index("audit_events_submission_idx").on(t.submissionId)]);

export const guideVersions = pgTable("guide_versions", {
  version: text("version").primaryKey(), status: text("status").$type<"draft" | "scheduled" | "active" | "retired" | "rejected">().notNull(),
  content: jsonb("content").$type<Guide>().notNull(), changeSummary: text("change_summary").notNull(),
  author: text("author").notNull(), pdfPath: text("pdf_path"), createdAt: createdAt(),
});

export const promptVersions = pgTable("prompt_versions", {
  id: text("id").primaryKey(), agent: text("agent").notNull(), version: text("version").notNull(),
  status: text("status").$type<"draft" | "active" | "retired" | "rejected">().notNull(),
  body: text("body").notNull(), changeSummary: text("change_summary").notNull(), author: text("author").notNull(), createdAt: createdAt(),
}, (t) => [uniqueIndex("prompt_agent_version_idx").on(t.agent, t.version)]);

export const changeApprovals = pgTable("change_approvals", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  kind: text("kind").$type<"guide" | "prompt">().notNull(), targetId: text("target_id").notNull(),
  action: text("action").$type<"approved" | "rejected">().notNull(), approver: text("approver").notNull(), role: text("role").notNull(),
  note: text("note").notNull(), replaced: text("replaced"), evalRunId: uuid("eval_run_id"), createdAt: createdAt(),
});

// ---------- Stand-in policy system (reached only through /api/policy-system/*) ----------
export const policyAccounts = pgTable("policy_accounts", {
  id: text("id").primaryKey(), name: text("name").notNull(), normalizedName: text("normalized_name").notNull(),
  state: text("state").notNull(), status: text("status").notNull(), policyNumber: text("policy_number"),
  brokerFirm: text("broker_firm").notNull(), effectiveDate: text("effective_date"), createdAt: createdAt(),
}, (t) => [index("policy_accounts_name_idx").on(t.normalizedName)]);

export const policySubmissions = pgTable("policy_submissions", {
  id: text("id").primaryKey(), externalRef: text("external_ref").notNull().unique(),
  insuredName: text("insured_name").notNull(), normalizedName: text("normalized_name").notNull(),
  state: text("state").notNull(), brokerFirm: text("broker_firm").notNull(), effectiveDate: text("effective_date"), tiv: doublePrecision("tiv"),
  status: text("status").$type<"registered" | "verified" | "quoted" | "declined" | "referred">().notNull(),
  payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
  receivedAt: at("received_at").notNull().defaultNow(), updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [index("policy_submissions_name_idx").on(t.normalizedName)]);

// ---------- Evals ----------
export const evalCases = pgTable("eval_cases", {
  id: text("id").primaryKey(), name: text("name").notNull(), sampleKey: text("sample_key").notNull(), expected: jsonb("expected").$type<EvalExpected>().notNull(),
});
export type EvalExpected = {
  fields: Record<string, string | number>; locationCount: number; tiv: number; claimsCount: number;
  missing: string[]; discrepancy: boolean; clearance: string; recommendation: Decision; authority: Tier; citedSections: string[];
};
export type EvalCheck = { name: string; expected: string; actual: string; pass: boolean };
export const evalRuns = pgTable("eval_runs", {
  id: uuid("id").primaryKey().defaultRandom(), status: text("status").$type<"running" | "completed" | "failed">().notNull().default("running"),
  modelId: text("model_id").notNull(), promptVersions: jsonb("prompt_versions").$type<Record<string, string>>().notNull(),
  guideVersion: text("guide_version").notNull(), triggeredBy: text("triggered_by").notNull(), total: integer("total").notNull(),
  startedAt: at("started_at").notNull().defaultNow(), finishedAt: at("finished_at"),
});
export const evalResults = pgTable("eval_results", {
  id: bigserial("id", { mode: "number" }).primaryKey(), runId: uuid("run_id").notNull().references(() => evalRuns.id),
  caseId: text("case_id").notNull(), pass: boolean("pass").notNull(), extractionAccuracy: doublePrecision("extraction_accuracy").notNull(),
  provenanceRate: doublePrecision("provenance_rate").notNull(), checks: jsonb("checks").$type<EvalCheck[]>().notNull(),
  latencyMs: integer("latency_ms").notNull(), error: text("error"), createdAt: createdAt(),
});
