import { Button } from "./Button";

type Props<T extends string> = {
  label: string;
  /** Keep the label for screen readers only. */
  hideLabel?: boolean;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
};

/** A row of toggle buttons: one choice out of a few. */
export function SegmentedControl<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <div role="group" aria-label={label} className="min-w-0 space-y-1.5">
      <p
        aria-hidden="true"
        className={hideLabel ? "sr-only" : "text-sm font-medium text-ink"}
      >
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map(([option, text]) => (
          <Button
            key={option}
            className="px-3!"
            variant={value === option ? "primary" : "outline"}
            aria-pressed={value === option}
            onClick={() => onChange(option)}
          >
            {text}
          </Button>
        ))}
      </div>
    </div>
  );
}
