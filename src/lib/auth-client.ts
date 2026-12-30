import { createAuthClient } from "better-auth/react";
export const authClient = createAuthClient();
/** Only paths on this site, so a crafted link cannot send someone elsewhere after sign-in. */
export const safeNext = (v: string | null | undefined) => {
  if (!v?.startsWith("/")) return "/inbox";
  const u = new URL(v, "http://site.invalid");
  return u.host === "site.invalid" && !u.pathname.startsWith("//") && !u.pathname.startsWith("/login") ? u.pathname + u.search : "/inbox";
};
