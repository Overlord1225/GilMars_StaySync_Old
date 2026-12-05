import { useRef } from "react";
import { useDismissDetails } from "@/components/layout/useDismissDetails";

/** The "•••" menu: rarely used and destructive actions live here. */
export function OverflowMenu({
  label,
  items,
}: {
  label: string;
  items: { label: string; disabled?: boolean; onSelect: () => void }[];
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useDismissDetails([ref]);
  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={label}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-control text-ink-muted transition-colors duration-ui hover:bg-brand-light hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden="true">•••</span>
      </summary>
      <div className="absolute right-0 top-12 z-dropdown w-48 rounded-card border border-rule bg-surface p-1 shadow-raised">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={item.disabled}
            className="min-h-11 w-full rounded-control px-3 text-left text-sm text-danger-700 hover:bg-danger-50 disabled:opacity-55"
            onClick={() => {
              if (ref.current) ref.current.open = false;
              item.onSelect();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}
