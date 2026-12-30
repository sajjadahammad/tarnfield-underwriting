import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { HttpPolicyClient } from "@/lib/policy/client";
import { getSubmission, handler, HttpError, logEvent, requireRole } from "@/lib/server-utils";
import { field } from "@/lib/types";

/** A person confirms the figures, then they go to the policy system as verified. Replaces manual keying. */
export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireRole(["assistant", "underwriter", "senior_underwriter", "cuo"], "sync to the policy system");
  const s = await getSubmission((await params).id);
  if (!s.extraction || s.status === "processing") throw new HttpError(409, "The agents have not finished reading this submission.");
  if (["quoted", "declined", "referred"].includes(s.status)) throw new HttpError(409, "The decision is already recorded in the policy system.");
  const x = s.extraction;
  let rec;
  try {
    rec = await new HttpPolicyClient().upsertSubmission({
      externalRef: s.ref, insuredName: s.insuredName, state: field(x, "state")?.value ?? "", brokerFirm: s.brokerFirm, effectiveDate: s.policyStartDate, tiv: s.tiv, status: "verified",
      payload: { fields: Object.fromEntries(x.fields.map((f) => [f.key, f.value])), locations: x.locations.map((l) => ({ ...Object.fromEntries(Object.entries(l.cells).map(([k, c]) => [k, c?.value ?? null])), tiv: l.tiv })), claims: x.claims.map(({ dateOfLoss, type, status, incurred }) => ({ dateOfLoss, type, status, incurred })) },
    });
  } catch (e) { console.error(e); throw new HttpError(502, "The policy system did not accept the record. Try again."); }
  await db.update(t.submissions).set({ policySystemId: rec.id, syncedAt: new Date() }).where(eq(t.submissions.id, s.id));
  await logEvent({ submissionId: s.id, actor: u.name, role: u.role, action: "policy.synced", detail: { policySystemId: rec.id } });
  return Response.json({ data: { policySystemId: rec.id } });
});
