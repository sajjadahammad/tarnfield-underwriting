import { desc, eq, like, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, t } from "@/db";
import { checkPolicyKey } from "@/lib/policy/auth";
import { normalizeName } from "@/lib/policy/normalize";
import { handler, HttpError } from "@/lib/server-utils";

const p = t.policySubmissions;
const view = ({ normalizedName: _n, ...r }: typeof p.$inferSelect) => r;

export const GET = handler(async (req: Request) => {
  checkPolicyKey(req);
  const q = new URL(req.url).searchParams, name = normalizeName(q.get("name") ?? ""), ref = q.get("externalRef");
  const rows = await db.select().from(p).where(ref ? eq(p.externalRef, ref) : name ? or(like(p.normalizedName, `%${name}%`), sql`${name} like '%' || ${p.normalizedName} || '%'`) : undefined).orderBy(desc(p.updatedAt)).limit(200);
  return Response.json({ data: rows.map(view) });
}, { open: true });

const body = z.object({
  externalRef: z.string().min(1).max(60), insuredName: z.string().min(1).max(200), state: z.string().max(30), brokerFirm: z.string().min(1).max(200),
  effectiveDate: z.string().max(30).nullish(), tiv: z.number().nonnegative().nullish(),
  status: z.enum(["registered", "verified", "quoted", "declined", "referred"]), receivedAt: z.iso.datetime({ offset: true }).optional(), payload: z.record(z.string(), z.unknown()).optional(),
});
/** Creates a record, or updates the one with the same externalRef, so a retry never makes a duplicate. */
export const POST = handler(async (req: Request) => {
  checkPolicyKey(req);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(422, z.prettifyError(parsed.error));
  const { receivedAt, payload, ...b } = parsed.data, now = new Date();
  const row = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7303)`);
    const [old] = await tx.select().from(p).where(eq(p.externalRef, b.externalRef));
    const set = { ...b, normalizedName: normalizeName(b.insuredName), updatedAt: now, ...(payload ? { payload } : {}) };
    if (old) {
      // Reading a file again must not undo a person's verification.
      const status = b.status === "registered" ? old.status : b.status;
      return { created: false, row: (await tx.update(p).set({ ...set, status }).where(eq(p.id, old.id)).returning())[0] };
    }
    const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(substring(${p.id} from '[0-9]+$')::int), 0) + 1` }).from(p);
    return { created: true, row: (await tx.insert(p).values({ ...set, id: `SUB-${now.getUTCFullYear()}-${String(next).padStart(4, "0")}`, receivedAt: receivedAt ? new Date(receivedAt) : now }).returning())[0] };
  });
  return Response.json({ data: view(row.row) }, { status: row.created ? 201 : 200 });
}, { open: true });
