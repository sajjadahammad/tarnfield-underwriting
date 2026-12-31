import type { Metadata } from "next";
import { Queue } from "@/components/queue";
import { listSubmissions, prepTime } from "@/lib/queries";
import { pageUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Queue" };
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await pageUser("/queue");
  return <Queue rows={await listSubmissions()} prep={await prepTime()} user={{ id: user.id, role: user.role }} initialView={(await searchParams).view} />;
}
