import { headers } from "next/headers";
import { AiSetup } from "@/components/ai-setup";
import { TopNav } from "@/components/nav";
import { providerStatus } from "@/lib/agents/provider";
import { demoAccounts } from "@/lib/demo";
import { currentOwnKey, ownKeyView } from "@/lib/own-key";
import { pageUser } from "@/lib/server-utils";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await pageUser((await headers()).get("x-page") ?? "/inbox"), own = await currentOwnKey(), p = providerStatus(own);
  return (
    <>
      <TopNav user={u} demo={demoAccounts()} ownKey={ownKeyView(own)} serverModel={own || !p.ready ? null : p.modelId} />
      {p.provider === "test-double" && p.ready && <p role="status" className="bg-warn-bg px-4 py-2 text-warn sm:px-6">Test double active. Agent results are scripted and do not come from a language model.</p>}
      {p.problem && <AiSetup problem={p.problem} />}
      <main className="px-4 pb-6 pt-4 sm:px-6">{children}</main>
    </>
  );
}
