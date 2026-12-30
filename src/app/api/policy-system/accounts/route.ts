import { and, eq, like, or, sql } from "drizzle-orm";
import { db, t } from "@/db";
import { checkPolicyKey } from "@/lib/policy/auth";
import { normalizeName } from "@/lib/policy/normalize";
import { handler } from "@/lib/server-utils";

export const GET = handler(async (req: Request) => {
  checkPolicyKey(req);
  const q = new URL(req.url).searchParams, name = normalizeName(q.get("name") ?? ""), state = q.get("state");
  const a = t.policyAccounts;
  const rows = await db.select().from(a).where(and(name ? or(like(a.normalizedName, `%${name}%`), sql`${name} like '%' || ${a.normalizedName} || '%'`) : undefined, state ? eq(a.state, state.toUpperCase()) : undefined)).orderBy(a.id).limit(100);
  return Response.json({ data: rows.map(({ normalizedName: _n, createdAt: _c, ...r }) => r) });
}, { open: true });
