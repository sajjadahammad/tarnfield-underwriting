import type { NextStep } from "@/lib/workflow";

/** One line that says what happens next and whose turn it is. */
export function NextStepBar({ step, children }: { step: NextStep; children?: React.ReactNode }) {
  return (
    <section aria-label="Next step" className="card flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
      <p><span className="block text-xs text-ink-2">{step.mine ? "Your next step" : `Next step: ${step.who}`}</span><span className="font-semibold">{step.title}</span></p>
      {children}
    </section>
  );
}
