"use client";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "./button";

/** Right-hand drawer. Focus trap, Escape and labelling come from Radix. */
export function Sheet({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-900/20 open:animate-in open:fade-in-0" />
        <Dialog.Content {...(description ? {} : { "aria-describedby": undefined })} className="drawer fixed inset-y-3 right-3 z-50 flex flex-col overflow-hidden rounded-panel border border-line bg-white shadow-xl open:animate-in open:slide-in-from-right-8 open:fade-in-0">
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
            <div><Dialog.Title className="display text-title">{title}</Dialog.Title>{description && <Dialog.Description className="mt-1 text-ui text-ink-2">{description}</Dialog.Description>}</div>
            <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close"><X className="size-4" /></Button></Dialog.Close>
          </div>
          <div className="pane-scroll flex-1 px-6 py-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
