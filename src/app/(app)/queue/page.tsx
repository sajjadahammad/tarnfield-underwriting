import type { Metadata } from "next";
import { Queue } from "@/components/queue";
import { listSubmissions, prepTime } from "@/lib/queries";
import { currentUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Queue" };
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  return <Queue rows={await listSubmissions()} prep={await prepTime()} userId={(await currentUser()).id} initialView={(await searchParams).view ?? "open"} />;
}
