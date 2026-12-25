import { Icon } from "@/components/Icon";
import { describe } from "../trace";
import type { ToolStep } from "../types";

/** What Genie did, in plain words. Opening a step shows the exact call and answer. */
export function ToolSteps({ steps }: { steps: ToolStep[] }) {
  return (
    <ul className="w-fit max-w-full space-y-1 border-l-2 border-line pl-3 text-sm" aria-label="What Genie did">
      {steps.map((step) => {
        const { label, outcome } = describe(step);
        return (
          <li key={step.id} className="animate-rise">
            <details>
              <summary className="flex cursor-pointer list-none items-start gap-2 rounded-lg text-mute hover:text-ink">
                {step.ok === undefined ? (
                  <span className="mt-1.5 size-2 shrink-0 animate-blink rounded-full bg-warm" />
                ) : (
                  <Icon name={step.ok ? "check" : "cross"} className={`mt-0.5 size-4 shrink-0 ${step.ok ? "text-accent" : "text-danger"}`} />
                )}
                <span>
                  {label}
                  {outcome && <span className="text-ink">: {outcome}</span>}
                </span>
              </summary>
              <pre className="mt-1 max-h-56 overflow-auto rounded-2xl bg-raised p-3 text-xs whitespace-pre-wrap">
                {step.name + "\n" + JSON.stringify({ arguments: step.args, result: step.result }, null, 1)}
              </pre>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
