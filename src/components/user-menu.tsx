"use client";
import { Check, ChevronDown, KeyRound, LogOut, Sparkles } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import type { DemoAccount } from "@/lib/demo";
import { providerInfo, type OwnKeyView } from "@/lib/models";
import { ROLE_LABEL, type Role } from "@/lib/types";
import { openDemo } from "./demo-accounts";
import { OwnKeySheet } from "./own-key";
import { Button } from "./ui/button";
import { Spinner } from "./ui/spinner";
import { Field, Input } from "./ui/fields";
import { Sheet } from "./ui/sheet";

const ITEM = "flex cursor-pointer items-center gap-2 rounded-control px-3 py-2 text-ui outline-none data-highlighted:bg-subtle";
export function UserMenu({ user, demo, ownKey, serverModel }: { user: { id: string; name: string; email: string; role: Role }; demo: DemoAccount[]; ownKey: OwnKeyView | null; serverModel: string | null }) {
  const [open, setOpen] = useState(false), [keyOpen, setKeyOpen] = useState(false), [leaving, setLeaving] = useState<string | null>(null);
  async function switchTo(a: DemoAccount) {
    setLeaving(`Switching to ${a.name}`);
    const e = await openDemo(a.id);
    if (e) { setLeaving(null); return void toast.error(e); }
    // A full load of the same page, so nothing from the last session stays on screen.
    window.location.reload();
  }
  async function signOut() {
    setLeaving("Signing out");
    const r = await authClient.signOut().catch(() => null);
    if (!r || r.error) { setLeaving(null); return void toast.error("You are still signed in. Try again."); }
    window.location.assign("/login");
  }
  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger disabled={!!leaving} aria-busy={!!leaving || undefined} className="flex items-center gap-2 rounded-control px-2.5 py-1.5 text-ui font-medium hover:bg-slate-100">
          {leaving ?? <>{user.name}<span className="hidden text-ink-3 sm:inline">{ROLE_LABEL[user.role]}</span></>}{leaving ? <Spinner /> : <ChevronDown aria-hidden className="size-3.5 text-ink-3" />}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={8} className="z-50 w-64 rounded-card border border-line bg-white p-1.5 shadow-lg">
            <p className="px-3 pb-2 pt-2"><span className="block font-semibold">{ROLE_LABEL[user.role]}</span><span className="caption break-all">{user.email}</span></p>
            {demo.length > 1 && <DropdownMenu.Group className="mb-1.5 border-y border-line py-1.5">
              <DropdownMenu.Label className="caption px-3 py-1">Switch demo account</DropdownMenu.Label>
              {demo.map((a) => <DropdownMenu.Item key={a.id} disabled={a.id === user.id} onSelect={() => void switchTo(a)} className={ITEM}><span className="min-w-0 flex-1">{a.name}<span className="caption block">{ROLE_LABEL[a.role]}</span></span>{a.id === user.id && <Check aria-label="Signed in" className="size-4 shrink-0" />}</DropdownMenu.Item>)}
            </DropdownMenu.Group>}
            <DropdownMenu.Item onSelect={() => setKeyOpen(true)} className={ITEM}><Sparkles aria-hidden className="size-4 shrink-0" /><span className="min-w-0">AI model<span className="caption block truncate">{ownKey ? `${providerInfo(ownKey.provider).label}, your key` : (serverModel ?? "Not set up")}</span></span></DropdownMenu.Item>
            <DropdownMenu.Item onSelect={() => setOpen(true)} className={ITEM}><KeyRound aria-hidden className="size-4" />Change password</DropdownMenu.Item>
            <DropdownMenu.Item onSelect={() => void signOut()} className={ITEM}><LogOut aria-hidden className="size-4" />Sign out</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <OwnKeySheet open={keyOpen} onOpenChange={setKeyOpen} saved={ownKey} />
      <Sheet open={open} onOpenChange={setOpen} title="Change password" description="This signs you out on your other devices."><PasswordForm done={() => setOpen(false)} /></Sheet>
    </>
  );
}
function PasswordForm({ done }: { done: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), newPassword = String(f.get("new"));
    if (newPassword !== f.get("again")) return setError("The new passwords do not match.");
    setBusy(true); setError("");
    const r = await authClient.changePassword({ currentPassword: String(f.get("current")), newPassword, revokeOtherSessions: true }).catch(() => null);
    setBusy(false);
    if (!r || r.error) return setError(r?.error?.status === 429 ? "Too many attempts. Wait a minute, then try again." : (r?.error?.message ?? "The password was not changed. Try again."));
    toast.success("Password changed"); done();
  }
  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
      <Field label="New password" hint="At least 12 characters."><Input name="new" type="password" autoComplete="new-password" minLength={12} required /></Field>
      <Field label="New password again"><Input name="again" type="password" autoComplete="new-password" minLength={12} required /></Field>
      {error && <p role="alert" className="rounded-control bg-bad-bg px-3 py-2 text-bad">{error}</p>}
      <Button type="submit" variant="primary" loading={busy}>{busy ? "Saving" : "Save password"}</Button>
    </form>
  );
}
