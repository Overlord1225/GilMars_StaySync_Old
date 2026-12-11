import { Check } from "lucide-react";

const STEPS = ["Send request", "Pay down payment", "Staff confirm"] as const;

/** Where the guest is in the direct-booking flow. `current` is 0-based. */
export function BookingSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol
      aria-label="Booking steps"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm sm:gap-x-3"
    >
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2"
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className="hidden h-px w-5 bg-rule-strong sm:block"
              />
            )}
            <span
              aria-hidden="true"
              className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                done
                  ? "bg-brand text-on-fill"
                  : active
                    ? "bg-mango text-on-mango"
                    : "border border-rule-strong text-ink-muted"
              }`}
            >
              {done ? (
                <Check className="size-3.5" strokeWidth={2} />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={
                active ? "font-semibold text-brand-dark" : "text-ink-muted"
              }
            >
              {label}
              {done && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
