import { asc, inArray } from "drizzle-orm";
import { db, t } from "@/db";
import { handler } from "@/lib/server-utils";
import { STATUSES, type SubmissionStatus } from "@/lib/types";
export const GET = handler(async (req: Request) => {
  const want = (new URL(req.url).searchParams.get("status") ?? "").split(",").filter((s): s is SubmissionStatus => (STATUSES as readonly string[]).includes(s));
  const s = t.submissions;
  const rows = await db.select({ id: s.id, ref: s.ref, insuredName: s.insuredName, brokerFirm: s.brokerFirm, status: s.status, policyStartDate: s.policyStartDate, tiv: s.tiv, receivedAt: s.receivedAt }).from(s).where(want.length ? inArray(s.status, want) : undefined).orderBy(asc(s.receivedAt)).limit(500);
  return Response.json({ data: rows });
});
