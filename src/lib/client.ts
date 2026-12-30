"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

export async function api<T = unknown>(url: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(url, { method: init.method ?? "POST", ...(init.form ? { body: init.form } : { headers: { "content-type": "application/json" }, body: JSON.stringify(init.json ?? {}) }) });
  const j = await res.json().catch(() => ({}));
  // The session ended while the page was open.
  if (res.status === 401) window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  if (!res.ok) throw new Error(j.error ?? (res.status === 413 ? "The files are too large to upload. Keep the total under 4 MB." : `Request failed (${res.status})`));
  return j.data as T;
}
/** Runs an action, shows the result, and refreshes server data. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <T,>(name: string, fn: () => Promise<T>, done?: string | ((r: T) => string)): Promise<T | undefined> => {
    setBusy(name);
    try { const r = await fn(); if (done) toast.success(typeof done === "function" ? done(r) : done); router.refresh(); return r; }
    catch (e) { toast.error((e as Error).message); router.refresh(); return undefined; }
    finally { setBusy(null); }
  }, [router]);
  return { busy, run };
}
/** Refreshes server data while agents are working. */
export function useLive(active: boolean, ms = 2000) {
  const router = useRouter();
  useEffect(() => { if (!active) return; const id = setInterval(() => router.refresh(), ms); return () => clearInterval(id); }, [active, ms, router]);
}
