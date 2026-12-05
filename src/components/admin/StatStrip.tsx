import { Link } from "react-router-dom";

export type Stat = {
  label: string;
  value: string;
  note: string;
  /** Makes the whole cell a link. */
  to?: string;
};

/** Flat summary row shared by the admin and owner dashboards. */
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <section
      aria-label="Summary"
      className={`grid gap-px overflow-hidden rounded-card border border-rule bg-rule sm:grid-cols-2 ${stats.length > 4 ? "lg:grid-cols-5 [&>:last-child:nth-child(odd)]:sm:col-span-2 [&>:last-child:nth-child(odd)]:lg:col-span-1" : "lg:grid-cols-4"}`}
    >
      {stats.map(({ label, value, note, to }) => (
        <div
          key={label}
          className={`relative bg-surface p-4 ${to ? "transition-colors duration-ui ease-ui hover:bg-brand-light" : ""}`}
        >
          <p className="text-sm font-medium text-ink-muted">{label}</p>
          <p className="mt-1 font-heading text-3xl font-semibold tabular-nums text-brand-dark">
            {to ? (
              <Link
                to={to}
                aria-label={`${label}: ${value}, ${note}`}
                className="after:absolute after:inset-0"
              >
                {value}
              </Link>
            ) : (
              value
            )}
          </p>
          <p className="text-sm text-ink-muted">{note}</p>
        </div>
      ))}
    </section>
  );
}
