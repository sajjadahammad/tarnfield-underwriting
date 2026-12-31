import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DemoAccounts } from "@/components/demo-accounts";
import { LoginForm, OwnAccount } from "@/components/login-form";
import { Mark } from "@/components/nav";
import { safeNext } from "@/lib/auth-client";
import { demoAccounts } from "@/lib/demo";
import { sessionUser } from "@/lib/server-utils";
import { setupProblem } from "@/lib/setup";
export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next, next = safeNext(Array.isArray(raw) ? raw[0] : raw);
  const problem = await setupProblem(), demo = demoAccounts();
  if (!problem && (await sessionUser())) redirect(next);
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <section className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-2.5"><Mark /><span className="display text-title-sm">Tarnfield</span></div>
        <h1 className="display text-title">Sign in</h1>
        <p className="mb-5 mt-1 text-ink-2">Submission intake and underwriting</p>
        {problem ? <div role="alert" className="rounded-control bg-bad-bg px-3 py-2.5 text-bad"><p className="font-semibold">Setup is not finished</p><p className="mt-1">{problem}</p><p className="mt-1">After changing a setting, deploy again.</p></div> : demo.length ? <>
          <DemoAccounts accounts={demo} next={next} />
          <OwnAccount next={next} />
        </> : <LoginForm next={next} autoFocus />}
      </section>
    </main>
  );
}
