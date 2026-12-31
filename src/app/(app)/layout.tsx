import { headers } from "next/headers";
import { TopNav } from "@/components/nav";
import { OwnKeyButton } from "@/components/own-key";
import { providerStatus } from "@/lib/agents/provider";
import { currentOwnKey, ownKeyView } from "@/lib/own-key";
import { pageUser } from "@/lib/server-utils";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await pageUser((await headers()).get("x-page") ?? "/inbox"), own = await currentOwnKey(), p = providerStatus(own);
  const notice = p.problem ?? (p.provider === "test-double" ? "Test double active. Agent results are scripted and do not come from a language model." : null);
  return (
    <>
      <TopNav user={u} ownKey={ownKeyView(own)} serverModel={own || !p.ready ? null : p.modelId} />
      {notice && <div role="status" className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-item bg-warn-bg px-4 py-2 text-warn sm:mx-6"><p>{notice}</p><OwnKeyButton /></div>}
      <main className="px-4 pb-6 sm:px-6">{children}</main>
    </>
  );
}
