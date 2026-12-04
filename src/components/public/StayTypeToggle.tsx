import { Button } from "../ui/Button";

export function StayTypeToggle({
  dayTour,
  onChange,
}: {
  dayTour: boolean;
  onChange: (dayTour: boolean) => void;
}) {
  return (
    <div role="group" aria-label="Type of stay" className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {(
          [
            [false, "Overnight stay"],
            [true, "Day tour"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={label}
            type="button"
            variant={dayTour === value ? "primary" : "outline"}
            aria-pressed={dayTour === value}
            onClick={() => onChange(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {dayTour && (
        <p className="text-sm text-ink-muted">
          A day tour is a single-day visit with no overnight stay. It uses the
          whole date, so choose one date.
        </p>
      )}
    </div>
  );
}
