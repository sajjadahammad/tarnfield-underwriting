"use client";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { AI_NOT_SET_UP } from "@/lib/client";
import { OwnKeySheet } from "./own-key";
import { Button } from "./ui/button";

/** Shown when the agents have no model to run on: once per person and browser tab, and again whenever they try to start the agents. */
export function AiSetup({ problem, userId }: { problem: string; userId: string }) {
  const [step, setStep] = useState<"closed" | "intro" | "key">("closed");
  useEffect(() => {
    const seen = `ai-setup:${userId}`, show = () => setStep("intro");
    if (!sessionStorage.getItem(seen)) { sessionStorage.setItem(seen, "1"); show(); }
    window.addEventListener(AI_NOT_SET_UP, show);
    return () => window.removeEventListener(AI_NOT_SET_UP, show);
  }, [userId]);
  return (
    <>
      <Dialog.Root open={step === "intro"} onOpenChange={(o) => !o && setStep("closed")}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-900/40 open:animate-in open:fade-in-0" />
          <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Content className="pointer-events-auto w-full max-w-md rounded-panel border border-line bg-white p-6 shadow-xl open:animate-in open:fade-in-0">
              <Dialog.Title className="display text-title">AI is not set up</Dialog.Title>
              <Dialog.Description className="mt-2 text-ink-2">The agents need an AI model to read submissions, and this site does not have one. Add your own key from Anthropic, OpenAI, Google or Mistral to run them. Your provider bills you for what you use.</Dialog.Description>
              <p className="mt-2 text-ink-2">You can look around without a key.</p>
              <p className="mt-4 rounded-control bg-subtle px-3 py-2 text-xs text-ink-2">For the administrator: {problem}</p>
              <div className="mt-5 flex flex-wrap justify-end gap-2"><Button onClick={() => setStep("closed")}>Look around</Button><Button variant="primary" onClick={() => setStep("key")}>Add my key</Button></div>
            </Dialog.Content>
          </div>
        </Dialog.Portal>
      </Dialog.Root>
      <OwnKeySheet open={step === "key"} onOpenChange={(o) => !o && setStep("closed")} saved={null} />
    </>
  );
}
