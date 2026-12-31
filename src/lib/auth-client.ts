import { createAuthClient } from "better-auth/react";
/** Always this site. Without an address the library reads BETTER_AUTH_URL while the page renders, and a badly written one would break sign-in. */
export const authClient = createAuthClient({ baseURL: typeof window === "undefined" ? "http://localhost" : window.location.origin });
/** Only paths on this site, so a crafted link cannot send someone elsewhere after sign-in. */
export const safeNext = (v: string | null | undefined) => {
  if (!v?.startsWith("/")) return "/inbox";
  const u = new URL(v, "http://site.invalid");
  return u.host === "site.invalid" && !u.pathname.startsWith("//") && !u.pathname.startsWith("/login") ? u.pathname + u.search : "/inbox";
};
