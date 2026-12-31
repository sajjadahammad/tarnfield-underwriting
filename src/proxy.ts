import { NextResponse, type NextRequest } from "next/server";

/** Tells the layout which page was asked for, so a signed-out visitor is redirected before any of the page is sent. */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-page", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: ["/inbox", "/queue", "/policy-system", "/governance", "/submissions/:id"] };
