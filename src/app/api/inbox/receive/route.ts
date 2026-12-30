import { after } from "next/server";
import { z } from "zod";
import { receiveEmail, type InboundEmail } from "@/lib/intake";
import { assertCapacity, executeRun, startRun } from "@/lib/pipeline";
import { handler, HttpError } from "@/lib/server-utils";

export const maxDuration = 300;
const text = z.object({ from: z.email(), subject: z.string().trim().min(1).max(300), body: z.string().max(20_000).default(""), messageId: z.string().max(300).optional(), inReplyTo: z.string().max(300).optional() });
const json = text.extend({ attachments: z.array(z.object({ filename: z.string().min(1).max(200), contentBase64: z.base64() })).max(10).default([]) });

function checkCaller(req: Request) {
  const secret = process.env.INBOX_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-webhook-secret") === secret) return;
  const origin = req.headers.get("origin");
  // The app's own upload drawer is same-origin; anything else needs the secret.
  if (!origin || new URL(origin).host !== req.headers.get("host")) throw new HttpError(401, "A valid x-webhook-secret header is required.");
}
const parse = <T,>(s: z.ZodType<T>, v: unknown): T => { const r = s.safeParse(v); if (!r.success) throw new HttpError(422, z.prettifyError(r.error)); return r.data; };

/** Accepts JSON (mail providers) or multipart form data (the upload drawer). */
export const POST = handler(async (req: Request) => {
  checkCaller(req);
  let email: InboundEmail;
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await req.formData();
    const files = form.getAll("attachments").filter((f): f is File => typeof f !== "string" && f.size > 0);
    email = { ...parse(text, Object.fromEntries([...form.entries()].filter(([k, v]) => typeof v === "string" && v !== "" && k !== "attachments"))), attachments: await Promise.all(files.map(async (f) => ({ filename: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))) };
  } else {
    const b = parse(json, await req.json().catch(() => null));
    email = { ...b, attachments: b.attachments.map((a) => ({ filename: a.filename, bytes: new Uint8Array(Buffer.from(a.contentBase64, "base64")) })) };
  }
  const r = await receiveEmail(email);
  if (r.duplicate) return Response.json({ data: { ...r, processing: false } });
  // Mail is never lost: if the agents cannot run now, the submission waits in the inbox.
  let problem: string | null = null;
  try {
    await assertCapacity();
    const runId = await startRun(r.submissionId, r.matched ? "broker_reply" : "new_email");
    after(() => executeRun(runId, r.submissionId));
  } catch (e) { if (!(e instanceof HttpError)) throw e; problem = e.message; }
  return Response.json({ data: { ...r, processing: !problem, problem } }, { status: 202 });
});
