"use client";
import { FileSpreadsheet, FileText, Reply } from "lucide-react";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import type { Detail } from "@/lib/queries";
import type { Role } from "@/lib/types";
import { cn, fmtStamp } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Field, Input, Textarea } from "./ui/fields";

export function EmailThread({ d, role }: { d: Detail; role: Role }) {
  const visible = d.emails.filter((e) => e.status !== "superseded"), closed = ["quoted", "declined"].includes(d.status);
  return (
    <section aria-label="Email thread" className="space-y-3">
      {visible.map((e) => e.status === "pending_approval" ? (closed ? null : <Composer key={e.id} d={d} email={e} role={role} />) : (
        <article key={e.id} className={cn("max-w-3xl rounded-2xl p-5", e.direction === "outbound" ? "ml-auto bg-ink text-white" : "card")}>
          <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{e.direction === "outbound" ? "Tarnfield Underwriting Operations" : e.fromAddress}</span><time className={cn("text-micro tabular-nums", e.direction === "outbound" ? "text-white/70" : "text-ink-3")}>{fmtStamp(e.sentAt)}</time></header>
          <p className="mb-2 font-medium">{e.subject}</p>
          <p className={cn("whitespace-pre-wrap leading-relaxed", e.direction === "outbound" ? "text-white/85" : "text-ink-2")}>{e.body}</p>
          {e.approvedBy && <p className="mt-3 text-micro text-white/70">Approved and sent by {e.approvedBy}</p>}
          {e.matchedBy && <p className="mt-3"><Badge tone="ok">Matched by {e.matchedBy}</Badge></p>}
          <ul className="mt-3 flex flex-wrap gap-1.5">{d.documents.filter((x) => x.emailId === e.id && x.parsed.kind !== "email").map((x) => <li key={x.id}><a href={`/api/documents/${x.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 py-1 text-micro font-medium text-ink-2 hover:bg-white">{x.parsed.kind === "pdf" ? <FileText className="size-3.5" /> : <FileSpreadsheet className="size-3.5" />}{x.filename}</a></li>)}</ul>
        </article>
      ))}
      {d.status === "awaiting_broker" && <SimulateReply d={d} />}
    </section>
  );
}
function Composer({ d, email, role }: { d: Detail; email: Detail["emails"][number]; role: Role }) {
  const [subject, setSubject] = useState(email.subject), [body, setBody] = useState(email.body), { busy, run } = useAction(), can = role === "assistant";
  return (
    <article className="ml-auto max-w-3xl rounded-2xl border border-warn-dot/40 bg-white p-5 shadow-card">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2"><Badge tone="warn">Pending Assistant Approval</Badge><span className="caption">To {email.toAddress}</span></header>
      <div className="space-y-3">
        <Field label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} readOnly={!can} /></Field>
        <Field label="Message"><Textarea rows={13} value={body} onChange={(e) => setBody(e.target.value)} readOnly={!can} /></Field>
      </div>
      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="caption">{can ? "Written by the agent. It is sent only when you approve it." : "Only an assistant can approve and send this."}</p>
        <Button variant="primary" dot loading={!!busy} disabled={!can || d.status === "processing"} onClick={() => void run("approve", () => api(`/api/submissions/${d.id}/broker-email/approve`, { json: { emailId: email.id, subject, body } }), "Email approved and sent")}>{busy ? "Sending" : "Approve & Send"}</Button>
      </footer>
    </article>
  );
}
function SimulateReply({ d }: { d: Detail }) {
  const [typed, setTyped] = useState(""), { busy, run } = useAction(), scripted = d.hasScriptedReply;
  return (
    <div className="ml-auto max-w-3xl space-y-2">
      {!scripted && <Field label="What does the broker reply?" hint="This demo file has no scripted reply, so write one."><Textarea rows={4} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Loc 1 was built in 1992 and Loc 2 in 2005." /></Field>}
      <div className="flex justify-end"><Button loading={!!busy} disabled={!scripted && typed.trim().length < 5} onClick={() => void run("reply", () => api<{ matchedBy: string }>(`/api/submissions/${d.id}/simulate-reply`, { json: typed.trim() ? { body: typed.trim() } : {} }), (r) => `Reply matched by ${r.matchedBy}`)}>{!busy && <Reply className="size-3.5" />}Simulate Broker Reply</Button></div>
    </div>
  );
}
