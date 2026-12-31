"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/fields";

export function LoginForm({ next, autoFocus }: { next: string; autoFocus?: boolean }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    const r = await authClient.signIn.email({ email: String(f.get("email")).trim(), password: String(f.get("password")) }).catch(() => null);
    // A full load, so nothing from an earlier session stays on screen.
    if (r && !r.error) return window.location.assign(next);
    setBusy(false);
    setError(r?.error?.status === 401 ? "That email and password do not match." : r?.error?.status === 429 ? "Too many attempts. Wait a minute, then try again." : r?.error?.status === 403 ? (r.error.message ?? "This account cannot sign in.") : "Sign-in is not working right now. Try again shortly.");
  }
  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <Field label="Email"><Input name="email" type="email" autoComplete="username" required autoFocus={autoFocus} /></Field>
      <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required /></Field>
      {error && <p role="alert" className="rounded-control bg-bad-bg px-3 py-2 text-bad">{error}</p>}
      <Button type="submit" variant="primary" loading={busy} className="w-full">{busy ? "Signing in" : "Sign in"}</Button>
      <p className="caption">Forgot your password? Ask your administrator for a new one.</p>
    </form>
  );
}
/** On a demo site: sign in with a password, or register. Both stay closed until asked for, so the demo accounts come first. */
export function OwnAccount({ next }: { next: string }) {
  const [mode, setMode] = useState<"in" | "new" | null>(null);
  return (
    <section aria-label="Your own account" className="mt-5 border-t border-line pt-4">
      <div className="grid grid-cols-2 gap-2">
        <Button aria-expanded={mode === "in"} className={mode === "in" ? "bg-slate-100" : undefined} onClick={() => setMode(mode === "in" ? null : "in")}>Use a password</Button>
        <Button aria-expanded={mode === "new"} className={mode === "new" ? "bg-slate-100" : undefined} onClick={() => setMode(mode === "new" ? null : "new")}>Create account</Button>
      </div>
      {mode && <div className="mt-4">{mode === "in" ? <LoginForm next={next} autoFocus /> : <RegisterForm next={next} />}</div>}
    </section>
  );
}
function RegisterForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError("");
    const r = await authClient.signUp.email({ name: String(f.get("name")).trim(), email: String(f.get("email")).trim(), password: String(f.get("password")) }).catch(() => null);
    if (r && !r.error) return window.location.assign(next);
    setBusy(false);
    const { status, code, message } = r?.error ?? {};
    setError(status === 429 ? "Too many attempts. Wait a minute, then try again." : code?.startsWith("USER_ALREADY_EXISTS") ? "That email already has an account. Use your password instead." : status && status < 500 && message ? message : "Your account was not created. Try again shortly.");
  }
  return (
    <form method="post" onSubmit={submit} className="space-y-4">
      <Field label="Name" hint="Shown to everyone on this demo, and kept in its records."><Input name="name" autoComplete="name" required minLength={2} maxLength={60} autoFocus /></Field>
      <Field label="Email"><Input name="email" type="email" autoComplete="username" required /></Field>
      <Field label="Password" hint="At least 12 characters. It cannot be reset by email."><Input name="password" type="password" autoComplete="new-password" minLength={12} required /></Field>
      {error && <p role="alert" className="rounded-control bg-bad-bg px-3 py-2 text-bad">{error}</p>}
      <Button type="submit" variant="primary" loading={busy} className="w-full">{busy ? "Creating your account" : "Create account"}</Button>
      <p className="caption">You join as an assistant. Switch to a demo account to try the other roles.</p>
    </form>
  );
}
