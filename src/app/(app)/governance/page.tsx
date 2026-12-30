import type { Metadata } from "next";
import { Governance } from "@/components/governance";
import { governanceData, listSubmissions } from "@/lib/queries";
import { pageUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Audit & Evals" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; record?: string; submission?: string }> }) {
  const q = await searchParams, user = await pageUser(`/governance?${new URLSearchParams(Object.entries(q))}`);
  return <Governance g={await governanceData()} rows={await listSubmissions()} role={user.role} tab={q.tab ?? "audit"} record={q.record} submission={q.submission} />;
}
