import type { Metadata } from "next";
import { Governance } from "@/components/governance";
import { governanceData, listSubmissions } from "@/lib/queries";
import { currentRole } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Audit & Evals" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; record?: string; submission?: string }> }) {
  const q = await searchParams;
  return <Governance g={await governanceData()} rows={await listSubmissions()} role={await currentRole()} tab={q.tab ?? "audit"} record={q.record} submission={q.submission} />;
}
