"use client";
import { Plus, Upload, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { api, useAction } from "@/lib/client";
import type { OwnKeyView } from "@/lib/models";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Field, Input, Textarea } from "./ui/fields";
import { Sheet } from "./ui/sheet";
import { UserMenu } from "./user-menu";

const TABS = [["/inbox", "Inbox"], ["/queue", "Queue"], ["/policy-system", "Policy System"], ["/governance", "Audit & Evals"]] as const;

export function Mark() {
  return <span aria-hidden className="flex size-7 items-center justify-center rounded-lg bg-ink text-white"><svg viewBox="0 0 28 28" className="size-7"><path d="M7 9h14M14 9v11M9.5 20h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></span>;
}
export function TopNav({ user, ownKey, serverModel }: { user: { name: string; email: string; role: Role }; ownKey: OwnKeyView | null; serverModel: string | null }) {
  const path = usePathname(), active = path.startsWith("/submissions") ? "/queue" : path;
  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-canvas/60 px-4 py-3 backdrop-blur-xl sm:px-6">
      <Link href="/inbox" className="flex items-center gap-2.5"><Mark /><span className="display text-title-sm">Tarnfield</span></Link>
      <nav aria-label="Main" className="order-3 flex w-full gap-1 overflow-x-auto rounded-full border border-white/80 bg-white/60 p-1 backdrop-blur-md lg:order-none lg:w-auto">
        {TABS.map(([href, label]) => {
          const on = active.startsWith(href);
          return <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("whitespace-nowrap rounded-full px-4 py-1.5 text-ui font-medium transition-colors", on ? "bg-ink text-white" : "text-ink-2 hover:bg-white")}>{label}</Link>;
        })}
      </nav>
      <div className="flex items-center gap-2"><UserMenu user={user} ownKey={ownKey} serverModel={serverModel} /><NewSubmission /></div>
    </header>
  );
}
function NewSubmission() {
  const [open, setOpen] = useState(false), [files, setFiles] = useState<File[]>([]);
  const { busy, run } = useAction(), router = useRouter(), picker = useRef<HTMLInputElement>(null);
  const add = (l: FileList | null) => { const next = [...(l ?? [])]; setFiles((f) => [...f, ...next.filter((n) => !f.some((o) => o.name === n.name))].slice(0, 10)); };
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    files.forEach((f) => form.append("attachments", f));
    const r = await run("send", () => api<{ submissionId: string; ref: string; matched: string | null; problem: string | null }>("/api/inbox/receive", { form }), (d) => (d.matched ? `Matched to ${d.ref} by ${d.matched}` : `${d.ref} received`));
    if (!r) return;
    if (r.problem) toast.warning(r.problem);
    setOpen(false); setFiles([]); router.push(`/inbox?id=${r.submissionId}`);
  }
  return (
    <>
      <Button variant="pill" size="sm" className="px-4 py-2" onClick={() => setOpen(true)}><Plus className="size-3.5" />New Submission</Button>
      <Sheet open={open} onOpenChange={setOpen} title="New incoming email" description="Acts as a broker emailing the shared inbox. The agents start reading as soon as it arrives.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="From (broker email)"><Input name="from" type="email" required placeholder="broker@example.com" /></Field>
          <Field label="Subject" hint="A reply that contains a reference such as TCI-2026-0003 is added to that file."><Input name="subject" required placeholder="New submission: insured name, effective date" /></Field>
          <Field label="Message"><Textarea name="body" rows={5} placeholder="Covering message from the broker" /></Field>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-2">Attachments</p>
            <button type="button" onClick={() => picker.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }} className="dotted flex w-full flex-col items-center gap-1.5 rounded-item border border-dashed border-line-strong px-4 py-7 text-center">
              <Upload className="size-4 text-ink-2" /><span className="font-medium">Drop files here, or choose files</span><span className="caption">PDF, XLSX or CSV. Up to 4 MB in total.</span>
            </button>
            <input ref={picker} type="file" multiple accept=".pdf,.xlsx,.csv" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
            <ul className="mt-2 space-y-1.5">{files.map((f) => <li key={f.name} className="flex items-center justify-between rounded-control bg-subtle py-1 pl-3 pr-1"><span className="truncate">{f.name}</span><Button variant="ghost" size="icon" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((o) => o !== f))}><X className="size-3.5" /></Button></li>)}</ul>
            <p className="caption mt-2">Need test files? Download a sample <a className="underline" href="/samples/kessler-machine-shop/Kessler_Application.pdf" download>application</a>, <a className="underline" href="/samples/kessler-machine-shop/Kessler_SOV.xlsx" download>schedule</a> and <a className="underline" href="/samples/kessler-machine-shop/Kessler_Loss_Runs.pdf" download>loss runs</a>.</p>
          </div>
          <Button type="submit" variant="primary" dot loading={!!busy} className="w-full">{busy ? "Sending" : "Send to inbox"}</Button>
        </form>
      </Sheet>
    </>
  );
}
