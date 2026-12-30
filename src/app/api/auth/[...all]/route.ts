import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Better Auth ships more endpoints than this product needs. For example, /update-user would let people change the name shown in audit records.
const ALLOWED: Record<string, string[]> = { GET: ["/get-session"], POST: ["/sign-in/email", "/sign-out", "/change-password"] };
const serve = async (req: Request) => {
  const path = new URL(req.url).pathname.replace(/^\/api\/auth/, "");
  if (!ALLOWED[req.method]?.includes(path)) return Response.json({ message: "Not found." }, { status: 404 });
  const h = toNextJsHandler(auth());
  return req.method === "GET" ? h.GET(req) : h.POST(req);
};
export const GET = serve;
export const POST = serve;
