"use client";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/fields";

export function LoginForm({ next }: { next: string }) {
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
      <Field label="Email"><Input name="email" type="email" autoComplete="username" required autoFocus /></Field>
      <Field label="Password"><Input name="password" type="password" autoComplete="current-password" required /></Field>
      {error && <p role="alert" className="rounded-control bg-bad-bg px-3 py-2 text-bad">{error}</p>}
      <Button type="submit" variant="primary" dot disabled={busy} className="w-full">{busy ? "Signing in" : "Sign in"}</Button>
      <p className="caption">Forgot your password? Ask your administrator for a new one.</p>
    </form>
  );
}
