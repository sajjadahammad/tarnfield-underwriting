import { cookies } from "next/headers";
import { OWN_KEY_COOKIE, ownKeyInput, ownKeyView, seal, testOwnKey } from "@/lib/own-key";
import { currentUser, handler, HttpError, logEvent } from "@/lib/server-utils";

export const maxDuration = 60;
/** Tests a person's own provider key, then keeps it encrypted in their browser. */
export const POST = handler(async (req: Request) => {
  const u = await currentUser(), b = ownKeyInput.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, b.error.issues[0].message);
  await testOwnKey(b.data);
  (await cookies()).set(OWN_KEY_COOKIE, seal(b.data, u.id), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 24 * 60 * 60 });
  await logEvent({ actor: u.name, role: u.role, action: "own_key.added", detail: { provider: b.data.provider, model: b.data.model } });
  return Response.json({ data: ownKeyView(b.data) });
});
export const DELETE = handler(async () => {
  const u = await currentUser();
  (await cookies()).delete(OWN_KEY_COOKIE);
  await logEvent({ actor: u.name, role: u.role, action: "own_key.removed" });
  return Response.json({ data: null });
});
