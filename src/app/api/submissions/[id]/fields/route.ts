import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { db, t } from "@/db";
import { currentOwnKey } from "@/lib/own-key";
import { executeRun, startRun } from "@/lib/pipeline";
import { getSubmission, handler, HttpError, logEvent, requireRole } from "@/lib/server-utils";
import { FIELD_KEYS, MONEY_FIELDS, parseMoney } from "@/lib/types";

export const maxDuration = 300;
const input = z.object({ key: z.enum(FIELD_KEYS), value: z.string().trim().min(1).max(1000), reason: z.string().trim().min(5, "Give a short reason.").max(500) });
/** Corrects one extracted value. The original and its source stay on the record, and the later agents run again. */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireRole(["assistant", "underwriter", "senior_underwriter", "cuo"], "correct values");
  const s = await getSubmission((await params).id);
  const b = input.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, b.error.issues[0].message);
  if (["policy_start_date", "policy_end_date"].includes(b.data.key) && !/^\d{4}-\d{2}-\d{2}$/.test(b.data.value)) throw new HttpError(422, "Use the date format YYYY-MM-DD.");
  if (MONEY_FIELDS.includes(b.data.key) && parseMoney(b.data.value) == null) throw new HttpError(422, "Enter an amount.");
  const x = s.extraction, f = x?.fields.find((e) => e.key === b.data.key);
  if (!x || !f) throw new HttpError(409, "There is no extracted value to correct.");
  const own = await currentOwnKey();
  const runId = await startRun(s.id, "field_correction", own);
  const from = f.value;
  f.correction = { originalValue: f.correction?.originalValue ?? f.value, by: u.name, at: new Date().toISOString(), reason: b.data.reason };
  f.value = b.data.value;
  if (f.key === "application_tiv" && !x.locations.length) x.tiv = parseMoney(f.value);
  await db.update(t.submissions).set({ extraction: x }).where(eq(t.submissions.id, s.id));
  await logEvent({ submissionId: s.id, actor: u.name, role: u.role, action: "field.corrected", detail: { key: f.key, from, to: f.value, reason: b.data.reason } });
  // A new name, state or broker can change clearance, but receipt is keyed on our reference, so the later stages are enough.
  after(() => executeRun(runId, s.id, own, "completeness"));
  return Response.json({ data: { runId } }, { status: 202 });
});
