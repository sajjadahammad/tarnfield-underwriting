"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <div className="glass mx-auto mt-16 max-w-lg p-8 text-center"><h1 className="display text-title">This page could not load</h1><p className="mt-2 text-ink-2">The database may be offline or not set up yet. Check that DATABASE_URL is correct and that setup has been run.</p><Button className="mt-5" variant="primary" onClick={reset}>Try again</Button></div>;
}
