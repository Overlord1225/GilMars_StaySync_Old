import type { InquiryStatus } from "@/lib/types";

const steps = ["Sent", "Resolved"];

export function StatusTimeline({ status }: { status: InquiryStatus }) {
  const currentIndex = status === "resolved" ? 1 : 0;
  return (
    <ol aria-label="Message status progress" className="grid grid-cols-2 gap-2">
      {steps.map((step, index) => {
        const current = index === currentIndex;
        const complete = index < currentIndex;
        return (
          <li
            key={step}
            aria-current={current ? "step" : undefined}
            className={`min-w-0 border-t-2 pt-2 ${complete || current ? "border-t-brand" : "border-t-border"}`}
          >
            <span
              className={`block text-xs leading-5 ${current ? "font-semibold text-brand-dark" : complete ? "font-medium text-ink" : "text-ink-muted"}`}
            >
              {step}
              {current ? " · current" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
