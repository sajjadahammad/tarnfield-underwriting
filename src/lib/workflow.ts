import { LEVEL } from "./authority";
import type { Role, SubmissionStatus, Tier } from "./types";

type File = { status: SubmissionStatus; pendingDraft: boolean; authority: Tier | null; assignedTo: string | null; underwriter: string | null };
/** `kind` says where the work is done: in the email thread, on flagged values, in the decision bar, or by running the agents. */
export type NextStep = { kind: "run" | "email" | "review" | "decide" | "wait"; title: string; who: string; mine: boolean };

/** What has to happen next on a file, and whether this person is the one to do it. Null once it is decided. */
export function nextStep(f: File, user: { id: string; role: Role }): NextStep | null {
  const assistant = (kind: NextStep["kind"], title: string): NextStep => ({ kind, title, who: "Assistant", mine: user.role === "assistant" });
  switch (f.status) {
    case "received": return assistant("run", "Run the agents");
    case "failed": return assistant("run", "Run the agents again");
    case "processing": return { kind: "wait", title: "Agents are reading the file", who: "Agents", mine: false };
    case "incomplete": return f.pendingDraft ? assistant("email", "Approve the email to the broker") : assistant("run", "Run the agents again to draft an email");
    case "awaiting_broker": return { kind: "wait", title: "Waiting for the broker to reply", who: "Broker", mine: false };
    case "assistant_review": return assistant("review", "Confirm the flagged values");
    case "ready": case "referred": {
      const able = !!f.authority && (LEVEL[user.role] ?? 0) >= LEVEL[f.authority]!;
      return { kind: "decide", title: "Make the decision", who: f.underwriter ?? "Unassigned", mine: able && f.assignedTo === user.id };
    }
    default: return null;
  }
}
/** The most urgent other file that is waiting for this person. */
export function nextFile<T extends File & { id: string; days: number | null }>(rows: T[], user: { id: string; role: Role }, not?: string): T | null {
  return rows.filter((r) => r.id !== not && nextStep(r, user)?.mine).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999))[0] ?? null;
}

const EVENT: Record<string, string> = {
  "auth.registered": "Registered", "email.received": "Email received", "email.reply_matched": "Broker reply matched to this file", "pipeline.completed": "Agents finished reading", "pipeline.failed": "Agent run failed",
  "broker_email.approved_and_sent": "Email to the broker approved and sent", "assistant.confirmed": "Flagged values confirmed", "field.corrected": "Value corrected",
  "policy.synced": "Sent to the policy system", "policy.sync_failed": "Policy system did not respond", "decision.quote": "Decided to quote", "decision.decline": "Decided to decline", "decision.refer": "Referred",
};
/** Plain words for an activity-log entry. The stored code does not change. */
export const eventLabel = (action: string) => EVENT[action] ?? action.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());
