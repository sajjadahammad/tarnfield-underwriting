import { latestRun } from "@/lib/pipeline";
import { getSubmission, handler } from "@/lib/server-utils";
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const s = await getSubmission((await params).id), run = await latestRun(s.id);
  return Response.json({ data: { status: s.status, run: run && { id: run.id, status: run.status, steps: run.steps.length } } });
});
