export const axisProps = {
  tick: { fill: "var(--color-ink-muted)", fontSize: 12 },
  stroke: "var(--color-rule)",
};

export const tooltipStyle = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-rule)",
  borderRadius: 8,
  color: "var(--color-ink)",
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Axis label for YYYY-MM keys; adds the year when the range spans two. */
export function monthTickFor(months: string[]) {
  const multiYear = new Set(months.map((m) => m.slice(0, 4))).size > 1;
  return (iso: string) => {
    const name = MONTH_NAMES[Number(iso.slice(5, 7)) - 1] ?? iso;
    return multiYear ? `${name} ${iso.slice(0, 4)}` : name;
  };
}
