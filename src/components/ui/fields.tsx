import { cn } from "@/lib/utils";
const base = "w-full rounded-control border border-line-strong bg-white px-3 py-2 text-ui text-ink placeholder:text-ink-3";
export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(base, className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea className={cn(base, "leading-relaxed", className)} {...p} />;
export const Select = ({ className, ...p }: React.ComponentProps<"select">) => <select className={cn(base, className)} {...p} />;
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="block"><span className="mb-1.5 block text-xs font-semibold text-ink-2">{label}</span>{children}{hint && <span className="mt-1 block text-micro text-ink-3">{hint}</span>}</label>
);
