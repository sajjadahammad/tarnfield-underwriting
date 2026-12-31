import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { OWN_KEY_COOKIE } from "@/lib/own-key";

// Better Auth ships more endpoints than this product needs. For example, /update-user would let people change the name shown in audit records.
const ALLOWED: Record<string, string[]> = { GET: ["/get-session"], POST: ["/sign-in/email", "/sign-in/demo", "/sign-up/email", "/sign-out", "/change-password"] };
const serve = async (req: Request) => {
  const path = new URL(req.url).pathname.replace(/^\/api\/auth/, "");
  if (!ALLOWED[req.method]?.includes(path)) return Response.json({ message: "Not found." }, { status: 404 });
  const h = toNextJsHandler(auth());
  const res = await (req.method === "GET" ? h.GET(req) : h.POST(req));
  // Signing out also forgets the person's own provider key.
  if (path === "/sign-out" && res.ok) res.headers.append("set-cookie", `${OWN_KEY_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`);
  return res;
};
export const GET = serve;
export const POST = serve;
