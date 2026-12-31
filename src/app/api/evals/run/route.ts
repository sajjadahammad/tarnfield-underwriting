import { after } from "next/server";
import { z } from "zod";
import { executeEval, startEval } from "@/lib/evals";
import { currentOwnKey } from "@/lib/own-key";
import { handler, logEvent, requireRole } from "@/lib/server-utils";
export const maxDuration = 300;
export const POST = handler(async (req: Request) => {
  const u = await requireRole(["compliance", "cuo"], "run the eval suite");
  const b = z.object({ caseIds: z.array(z.string()).optional() }).safeParse(await req.json().catch(() => ({})));
  const own = await currentOwnKey();
  const { run, cases } = await startEval(u.name, own, b.data?.caseIds);
  await logEvent({ actor: u.name, role: u.role, action: "eval.started", detail: { runId: run.id, cases: cases.length } });
  after(() => executeEval(run.id, cases, own));
  return Response.json({ data: { runId: run.id, total: cases.length } }, { status: 202 });
});
