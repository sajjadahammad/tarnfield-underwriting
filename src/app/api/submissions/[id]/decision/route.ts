import { z } from "zod";
import { recordDecision } from "@/lib/decisions";
import { currentUser, handler, HttpError } from "@/lib/server-utils";
import { decisionInput } from "@/lib/types";

export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const b = decisionInput.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(422, b.error.issues[0]?.message ?? z.prettifyError(b.error));
  return Response.json({ data: await recordDecision((await params).id, await currentUser(), b.data) });
});
