import { after } from "next/server";
import { z } from "zod";
import { executeEval, startEval } from "@/lib/evals";
import { handler, logEvent, requireRole } from "@/lib/server-utils";
export const maxDuration = 300;
export const POST = handler(async (req: Request) => {
  const u = await requireRole(["compliance", "cuo"], "run the eval suite. Switch to Compliance or CUO");
  const b = z.object({ caseIds: z.array(z.string()).optional() }).safeParse(await req.json().catch(() => ({})));
  const { run, cases } = await startEval(u.name, b.data?.caseIds);
  await logEvent({ actor: u.name, role: u.role, action: "eval.started", detail: { runId: run.id, cases: cases.length } });
  after(() => executeEval(run.id, cases));
  return Response.json({ data: { runId: run.id, total: cases.length } }, { status: 202 });
});
