import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Workbench } from "@/components/workbench";
import { db, t } from "@/db";
import { submissionDetail } from "@/lib/queries";
import { pageUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Submission" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, user = await pageUser(`/submissions/${id}`), d = await submissionDetail(id);
  if (!d) notFound();
  const [g] = d.triage ? await db.select({ pdf: t.guideVersions.pdfPath }).from(t.guideVersions).where(eq(t.guideVersions.version, d.triage.guideVersion)) : [];
  return <Workbench d={d} role={user.role} guidePdf={g?.pdf ?? null} />;
}
