import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { verifyRecord } from "@/lib/decisions";
import { handler, HttpError, isUuid } from "@/lib/server-utils";
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const [r] = isUuid(id) ? await db.select().from(t.auditRecords).where(eq(t.auditRecords.id, id)) : [];
  if (!r) throw new HttpError(404, "Audit record not found.");
  return new Response(JSON.stringify({ ...r, integrity: { algorithm: "sha256", verified: verifyRecord(r) } }, null, 2), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="audit-${r.submissionRef}-${r.seq}.json"` } });
});
