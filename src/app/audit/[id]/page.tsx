import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuditPacket } from "@/components/audit-packet";
import { PrintButton } from "@/components/print-button";
import { auditRecord } from "@/lib/queries";
import { pageUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Audit packet" };
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await pageUser(`/audit/${id}`);
  const r = await auditRecord(id);
  if (!r) notFound();
  return <main className="mx-auto min-h-dvh max-w-4xl bg-white px-6 py-8 sm:px-12"><div className="mb-6 flex items-center justify-between border-b border-line pb-4"><p className="font-semibold">Tarnfield Commercial Insurance: decision audit packet</p><PrintButton /></div><AuditPacket r={r} print /></main>;
}
