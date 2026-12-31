import { cn } from "@/lib/utils";

/** A grey block in the shape of what is coming. */
export const Skeleton = ({ className }: { className?: string }) => <span aria-hidden className={cn("block animate-pulse rounded-md bg-slate-900/10", className)} />;
export const SkeletonText = ({ lines = 3 }: { lines?: number }) => <span className="block space-y-2">{Array.from({ length: lines }, (_, i) => <Skeleton key={i} className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")} />)}</span>;
