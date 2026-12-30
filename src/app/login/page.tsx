import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Mark } from "@/components/nav";
import { safeNext } from "@/lib/auth-client";
import { sessionUser } from "@/lib/server-utils";
export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next, next = safeNext(Array.isArray(raw) ? raw[0] : raw);
  if (await sessionUser()) redirect(next);
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <section className="glass w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-2.5"><Mark /><span className="display text-title-sm">Tarnfield</span></div>
        <h1 className="display text-title">Sign in</h1>
        <p className="mb-5 mt-1 text-ink-2">Submission intake and underwriting</p>
        <LoginForm next={next} />
      </section>
    </main>
  );
}
