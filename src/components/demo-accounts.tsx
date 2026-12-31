"use client";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { DemoAccount } from "@/lib/demo";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { Spinner } from "./ui/spinner";

const DOES: Record<Role, string> = { assistant: "Runs the agents and emails brokers", underwriter: "Decides files up to $10M", senior_underwriter: "Decides files up to $50M", cuo: "Decides any file", compliance: "Audits decisions and runs evals" };

/** Returns an error to show, or null once the new session is in place. */
export async function openDemo(id: string): Promise<string | null> {
  const r = await fetch("/api/auth/sign-in/demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
  if (r?.ok) return null;
  return r?.status === 429 ? "Too many attempts. Wait a minute, then try again." : "That account could not be opened. Try again.";
}
export function DemoAccounts({ accounts, next }: { accounts: DemoAccount[]; next: string }) {
  const [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  async function open(id: string) {
    setBusy(id); setError(null);
    const e = await openDemo(id);
    // A full load, so nothing from an earlier session stays on screen.
    if (!e) return window.location.assign(next);
    setBusy(null); setError(e);
  }
  return (
    <section aria-labelledby="demo-title">
      <h2 id="demo-title" className="font-semibold">Choose a demo account</h2>
      <p className="caption mt-0.5">No password needed. You can switch at any time.</p>
      <ul className="mt-3 divide-y divide-line rounded-control border border-line">
        {accounts.map((a) => (
          <li key={a.id}><button type="button" disabled={!!busy} aria-busy={busy === a.id || undefined} onClick={() => void open(a.id)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-subtle disabled:cursor-default">
            <span className="min-w-0"><span className="font-medium">{a.name}</span> <span className="text-ink-3">{ROLE_LABEL[a.role]}</span><span className="caption block">{DOES[a.role]}</span></span>
            {busy === a.id ? <Spinner /> : <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3" />}
          </button></li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 rounded-control bg-bad-bg px-3 py-2 text-bad">{error}</p>}
    </section>
  );
}
