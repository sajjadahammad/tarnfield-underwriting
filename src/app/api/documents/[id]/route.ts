import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { handler, HttpError, isUuid } from "@/lib/server-utils";
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const [d] = isUuid(id) ? await db.select().from(t.documents).where(eq(t.documents.id, id)) : [];
  if (!d) throw new HttpError(404, "Document not found.");
  return new Response(new Uint8Array(d.bytes), { headers: { "content-type": d.mime, "content-disposition": `${d.mime === "application/pdf" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.filename)}`, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600" } });
});
