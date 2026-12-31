import { Skeleton, SkeletonText } from "./ui/skeleton";

/** Page outlines shown while a page loads. Each uses the layout of the real page, so nothing jumps when it arrives. */
const Page = ({ label, className, children }: { label: string; className: string; children: React.ReactNode }) => <div role="status" aria-busy="true" className={className}><span className="sr-only">Loading {label}</span>{children}</div>;
const many = (n: number, f: (i: number) => React.ReactNode) => Array.from({ length: n }, (_, i) => f(i));
const Rows = ({ n, cols }: { n: number; cols: number }) => <div className="card divide-y divide-line">{many(n, (i) => <div key={i} className="flex items-center gap-6 px-3 py-4">{many(cols, (j) => <Skeleton key={j} className={j ? "hidden h-3 flex-1 sm:block" : "h-3 flex-1"} />)}</div>)}</div>;
const Card = ({ lines }: { lines: number }) => <div className="card p-4"><Skeleton className="mb-4 h-4 w-28" /><SkeletonText lines={lines} /></div>;

export const InboxSkeleton = () => (
  <Page label="inbox" className="layout-inbox">
    <div className="glass max-h-96 overflow-hidden p-4 xl:max-h-none"><h1 className="display mb-4 text-title">Inbox</h1><div className="space-y-2">{many(7, (i) => <div key={i} className="rounded-item border border-line bg-white p-3"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="mt-2 h-3 w-1/2" /><Skeleton className="mt-3 h-5 w-20 rounded-full" /></div>)}</div></div>
    <div className="glass min-w-0 space-y-4 overflow-hidden p-4 sm:p-5"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-64" /><Card lines={2} /><Card lines={7} /></div>
    <div className="glass space-y-3 overflow-hidden p-4"><Card lines={7} /><Card lines={3} /><Card lines={2} /></div>
  </Page>
);
export const QueueSkeleton = () => (
  <Page label="queue" className="space-y-4">
    <h1 className="display text-title-lg">Underwriting Queue</h1>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{many(4, (i) => <div key={i} className="card p-4"><div className="flex items-center gap-2.5"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-3.5 w-28" /></div><Skeleton className="mt-4 h-8 w-16" /><Skeleton className="mt-2 h-3 w-40" /></div>)}</div>
    <div className="glass p-3 sm:p-4"><Skeleton className="mb-3 h-8 w-72 rounded-full" /><Rows n={7} cols={6} /></div>
  </Page>
);
export const WorkbenchSkeleton = () => (
  <Page label="submission" className="space-y-4">
    <div className="glass flex flex-wrap items-end justify-between gap-4 p-5"><div><Skeleton className="h-3 w-16" /><Skeleton className="mt-3 h-8 w-72" /><Skeleton className="mt-3 h-3 w-48" /></div><div className="flex flex-wrap gap-7">{many(4, (i) => <div key={i}><Skeleton className="h-3 w-20" /><Skeleton className="mt-2 h-5 w-24" /></div>)}</div></div>
    <div className="layout-workbench"><div className="min-w-0 space-y-4"><Card lines={5} /><Card lines={2} /><Card lines={9} /></div><div className="pane-sticky flex min-h-0 flex-col"><div className="glass flex min-h-96 flex-1 flex-col p-4"><Skeleton className="mb-4 h-5 w-24" /><PageOutline /></div></div></div>
  </Page>
);
export const GovernanceSkeleton = () => (
  <Page label="audit and evals" className="space-y-4">
    <h1 className="display text-title-lg">Audit &amp; Evals</h1>
    <div className="layout-split"><div className="glass space-y-2 p-4"><Skeleton className="mb-3 h-10 w-full rounded-control" />{many(6, (i) => <div key={i} className="rounded-item border border-line bg-white p-3"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="mt-2 h-3 w-1/2" /></div>)}</div><div className="min-w-0 space-y-4"><Card lines={6} /><Card lines={8} /></div></div>
  </Page>
);
export const PolicySystemSkeleton = () => (
  <Page label="policy system" className="space-y-4">
    <h1 className="display text-title-lg">Policy System</h1>
    {many(2, (i) => <div key={i} className="glass p-4"><Skeleton className="mb-4 h-5 w-32" /><Rows n={5} cols={6} /></div>)}
  </Page>
);
/** The outline of a document page. */
export const PageOutline = () => <span className="card block flex-1 space-y-6 p-8"><Skeleton className="h-5 w-1/2" /><SkeletonText lines={4} /><SkeletonText lines={5} /><SkeletonText lines={3} /></span>;
