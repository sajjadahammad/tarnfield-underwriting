import { after } from "next/server";
import { currentOwnKey } from "@/lib/own-key";
import { executeRun, startRun } from "@/lib/pipeline";
import { currentUser, getSubmission, handler } from "@/lib/server-utils";

export const maxDuration = 300;
export const POST = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const s = await getSubmission((await params).id);
  const u = await currentUser(), own = await currentOwnKey();
  const runId = await startRun(s.id, `manual:${u.role}`, own);
  after(() => executeRun(runId, s.id, own));
  return Response.json({ data: { runId } }, { status: 202 });
});
