import { BOOKING_STEPS, type BookingStep } from "@/lib/booking";

const labels: Record<BookingStep, string> = {
  requested: "Requested",
  paid: "Paid",
  confirmed: "Confirmed",
  completed: "Completed",
};

export function BookingTimeline({ step }: { step: BookingStep }) {
  const current = BOOKING_STEPS.indexOf(step);
  return (
    <ol aria-label="Booking progress" className="grid grid-cols-4 gap-1">
      {BOOKING_STEPS.map((item, index) => (
        <li
          key={item}
          aria-current={index === current ? "step" : undefined}
          className={`border-t-4 pt-1 text-xs ${index <= current ? "border-brand font-semibold text-brand-dark" : "border-rule text-ink-muted"}`}
        >
          {labels[item]}
          {index <= current && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
