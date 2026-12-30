import { cookies } from "next/headers";
import { z } from "zod";
import { handler, HttpError, ROLE_COOKIE } from "@/lib/server-utils";
import { ROLES } from "@/lib/types";
export const POST = handler(async (req: Request) => {
  const b = z.object({ role: z.enum(ROLES) }).safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, "Unknown role.");
  (await cookies()).set(ROLE_COOKIE, b.data.role, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return Response.json({ data: { role: b.data.role } });
});
