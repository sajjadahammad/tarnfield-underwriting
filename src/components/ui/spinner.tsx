"use client";
import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

/** Nine pixels that light up in turn. Takes the text colour. */
export const Spinner = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 14 14" fill="currentColor" className={cn("pixels size-3.5 shrink-0", className)}>{Array.from({ length: 9 }, (_, i) => <rect key={i} x={(i % 3) * 5} y={Math.floor(i / 3) * 5} width="4" height="4" />)}</svg>
);
/** Place inside a Link. Shows while that link is opening; the space is always kept, so nothing shifts. */
export function LinkSpinner({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return <Spinner className={cn("transition-opacity", pending ? "opacity-100 delay-100" : "opacity-0", className)} />;
}
