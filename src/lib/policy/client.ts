import { normalizeName } from "./normalize";

export type PolicyAccount = { id: string; name: string; state: string; status: string; policyNumber: string | null; brokerFirm: string; effectiveDate: string | null };
export type PolicySubmission = { id: string; externalRef: string; insuredName: string; state: string; brokerFirm: string; effectiveDate: string | null; tiv: number | null; status: string; receivedAt: string };
export type NewPolicySubmission = {
  externalRef: string; insuredName: string; state: string; brokerFirm: string; effectiveDate?: string | null; tiv?: number | null;
  status: "registered" | "verified" | "quoted" | "declined" | "referred"; receivedAt?: string; payload?: Record<string, unknown>;
};
export interface PolicyClient {
  searchAccounts(q: { name: string; state?: string }): Promise<PolicyAccount[]>;
  searchSubmissions(q: { name: string }): Promise<PolicySubmission[]>;
  upsertSubmission(s: NewPolicySubmission): Promise<PolicySubmission>;
}

function baseUrl() {
  // Never taken from the request's Host header, which a caller controls.
  if (process.env.POLICY_SYSTEM_BASE_URL) return process.env.POLICY_SYSTEM_BASE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://127.0.0.1:${process.env.PORT ?? 3000}`;
}

/** Talks to the policy system over HTTP only. Point POLICY_SYSTEM_BASE_URL at the real one to switch. */
export class HttpPolicyClient implements PolicyClient {
  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${baseUrl()}/api/policy-system${path}`, {
      ...init, cache: "no-store", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", ...(process.env.POLICY_SYSTEM_API_KEY ? { "x-api-key": process.env.POLICY_SYSTEM_API_KEY } : {}) },
    });
    if (!res.ok) throw new Error(`Policy system returned ${res.status} for ${init?.method ?? "GET"} ${path.split("?")[0]}`);
    return ((await res.json()) as { data: T }).data;
  }
  searchAccounts(q: { name: string; state?: string }) {
    return this.call<PolicyAccount[]>(`/accounts?${new URLSearchParams({ name: q.name, ...(q.state ? { state: q.state } : {}) })}`);
  }
  searchSubmissions(q: { name: string }) { return this.call<PolicySubmission[]>(`/submissions?${new URLSearchParams(q)}`); }
  upsertSubmission(s: NewPolicySubmission) { return this.call<PolicySubmission>("/submissions", { method: "POST", body: JSON.stringify(s) }); }
}

/** Fixed records for evals and tests, so results do not depend on what is in the live ledger. */
export class MemoryPolicyClient implements PolicyClient {
  constructor(private accounts: PolicyAccount[], private subs: PolicySubmission[] = []) {}
  async searchAccounts(q: { name: string; state?: string }) {
    const n = normalizeName(q.name);
    return this.accounts.filter((a) => (normalizeName(a.name).includes(n) || n.includes(normalizeName(a.name))) && (!q.state || a.state === q.state));
  }
  async searchSubmissions(q: { name: string }) {
    const n = normalizeName(q.name);
    return this.subs.filter((s) => normalizeName(s.insuredName).includes(n) || n.includes(normalizeName(s.insuredName)));
  }
  async upsertSubmission(s: NewPolicySubmission) {
    const rec: PolicySubmission = { id: `SUB-EVAL-${this.subs.length + 1}`, externalRef: s.externalRef, insuredName: s.insuredName, state: s.state, brokerFirm: s.brokerFirm, effectiveDate: s.effectiveDate ?? null, tiv: s.tiv ?? null, status: s.status, receivedAt: s.receivedAt ?? new Date().toISOString() };
    this.subs.push(rec);
    return rec;
  }
}
