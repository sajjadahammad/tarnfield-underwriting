import { TopNav } from "@/components/nav";
import { providerStatus } from "@/lib/agents/provider";
import { sessionUser } from "@/lib/server-utils";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await sessionUser(), p = providerStatus();
  // The page itself redirects to sign-in.
  if (!u) return children;
  const notice = p.problem ?? (p.provider === "test-double" ? "Test double active. Agent results are scripted and do not come from a language model." : null);
  return (
    <>
      <TopNav user={u} />
      {notice && <p role="status" className="mx-4 mb-3 rounded-item bg-warn-bg px-4 py-2.5 text-warn sm:mx-6">{notice}</p>}
      <main className="px-4 pb-6 sm:px-6">{children}</main>
    </>
  );
}
