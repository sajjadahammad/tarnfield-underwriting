"use client";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { OWN_KEY_PROVIDERS, providerInfo, type OwnKeyProvider, type OwnKeyView } from "@/lib/models";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/fields";
import { Sheet } from "./ui/sheet";

export function OwnKeySheet({ open, onOpenChange, saved }: { open: boolean; onOpenChange: (o: boolean) => void; saved: OwnKeyView | null }) {
  return <Sheet open={open} onOpenChange={onOpenChange} title="Use your own AI key" description="Agent runs you start will use your account with this provider, and it will bill you.">{open && <OwnKeyForm saved={saved} done={() => onOpenChange(false)} />}</Sheet>;
}
function OwnKeyForm({ saved, done }: { saved: OwnKeyView | null; done: () => void }) {
  const [provider, setProvider] = useState<OwnKeyProvider>(saved?.provider ?? "anthropic"), [key, setKey] = useState(""), [model, setModel] = useState(""), { busy, run } = useAction(), p = providerInfo(provider);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (await run("save", () => api("/api/own-key", { json: { provider, key, model } }), `${p.label} key works and is saved`)) done();
  }
  return (
    <div className="space-y-5">
      {saved && <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p className="font-semibold">{providerInfo(saved.provider).label} key ending {saved.ending}</p><p className="cite text-ink-3">{saved.model}</p></div>
        <Button size="sm" loading={busy === "remove"} disabled={!!busy} onClick={() => void run("remove", async () => { await api("/api/own-key", { method: "DELETE" }); return true; }, "Key removed").then((r) => r && done())}>{busy === "remove" ? "Removing" : "Remove key"}</Button>
      </div>}
      <form method="post" onSubmit={save} className="space-y-4">
        <Field label="Provider"><Select value={provider} onChange={(e) => { setProvider(e.target.value as OwnKeyProvider); setModel(""); }}>{OWN_KEY_PROVIDERS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select></Field>
        <Field label={`${p.label} API key`}><Input type="password" autoComplete="off" spellCheck={false} required minLength={10} value={key} onChange={(e) => setKey(e.target.value)} /></Field>
        <a className="inline-flex items-center gap-1 underline" href={p.keys} target="_blank" rel="noreferrer">Get a key from {p.label}<ExternalLink aria-hidden className="size-3" /></a>
        <Field label="Model (optional)" hint={`Leave empty to use ${p.model}.`}><Input value={model} onChange={(e) => setModel(e.target.value)} placeholder={p.model} autoComplete="off" spellCheck={false} /></Field>
        <Button type="submit" variant="primary" dot loading={busy === "save"} disabled={!!busy || key.trim().length < 10} className="w-full">{busy === "save" ? "Testing the key" : "Test and save"}</Button>
      </form>
      <ul className="list-disc space-y-1 pl-5 text-ink-2">
        <li>The key is encrypted in this browser. It is not stored in our database, and signing out removes it.</li>
        <li>Runs you start send the submission&apos;s emails and documents to this provider.</li>
        <li>Set a spending limit with the provider first.</li>
      </ul>
    </div>
  );
}
/** Shown in the page notice when the agents have no model to run on. */
export function OwnKeyButton() {
  const [open, setOpen] = useState(false);
  return <><Button size="sm" onClick={() => setOpen(true)}>Use your own key</Button><OwnKeySheet open={open} onOpenChange={setOpen} saved={null} /></>;
}
