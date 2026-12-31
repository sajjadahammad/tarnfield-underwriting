import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

export const buttonVariants = cva("inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45", {
  variants: {
    variant: {
      primary: "rounded-control bg-ink text-white shadow-sm hover:bg-ink-soft",
      secondary: "rounded-control border border-line-strong bg-white text-ink shadow-control hover:bg-slate-50",
      ghost: "rounded-control text-ink-2 hover:bg-slate-900/5",
      pill: "rounded-full bg-ink text-white hover:bg-ink-soft",
    },
    size: { md: "px-4 py-2.5 text-ui", sm: "px-3 py-1.5 text-xs", icon: "size-8 p-0" },
  },
  defaultVariants: { variant: "secondary", size: "md" },
});
type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; dot?: boolean; /** Shows a spinner and blocks a second click. */ loading?: boolean };
export function Button({ className, variant, size, asChild, dot, loading, disabled, children, type = "button", ...p }: Props) {
  const cls = cn(buttonVariants({ variant, size }), className);
  if (asChild) return <Slot.Root className={cls} {...p}>{children}</Slot.Root>;
  return <button type={type} className={cn(cls, loading && "disabled:cursor-progress disabled:opacity-80")} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>{loading ? <Spinner /> : dot && <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" />}{children}</button>;
}
