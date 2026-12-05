import { STAY_HOURS } from "@/lib/policies";

/** Two choices, each carrying its own hours. */
export function StayTypeToggle({
  dayTour,
  onChange,
}: {
  /** Null when nothing is picked yet. */
  dayTour: boolean | null;
  onChange: (dayTour: boolean) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Type of stay"
      className="grid grid-cols-2 gap-2"
    >
      {(
        [
          [false, "Overnight stay", STAY_HOURS.overnight],
          [true, "Day tour", `${STAY_HOURS.day_tour}, one date`],
        ] as const
      ).map(([value, label, hours]) => (
        <button
          key={label}
          type="button"
          aria-pressed={dayTour === value}
          onClick={() => onChange(value)}
          className={`min-h-11 rounded-card border px-3 py-2.5 text-left transition-colors duration-ui ease-ui ${dayTour === value ? "border-brand bg-brand-light" : "border-rule bg-surface hover:border-brand"}`}
        >
          <span className="block font-semibold text-brand-dark">{label}</span>
          <span className="mt-0.5 block text-xs leading-5 text-ink-muted">
            {hours}
          </span>
        </button>
      ))}
    </div>
  );
}
