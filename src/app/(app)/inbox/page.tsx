import type { Metadata } from "next";
import { Inbox } from "@/components/inbox";
import { listSubmissions, submissionDetail } from "@/lib/queries";
import { nextFile } from "@/lib/workflow";
import { pageUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Inbox" };
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams, user = await pageUser(id ? `/inbox?id=${id}` : "/inbox"), rows = await listSubmissions(), pick = id ?? (nextFile(rows, user) ?? rows.find((r) => r.pendingDraft) ?? rows[0])?.id;
  const detail = pick ? await submissionDetail(pick) : null;
  // Keyed by file and draft, so the composer never shows an old draft.
  return <Inbox key={detail ? `${detail.id}:${detail.emails.length}` : "none"} rows={rows} detail={detail} user={{ id: user.id, role: user.role }} />;
}
