import type { ReactElement } from "react";
import { ResponsiveContainer } from "recharts";
import { Card } from "@/components/ui/Card";

/** `summary` is the text equivalent of the chart: list every value in it. */
export function ChartCard({
  title,
  empty,
  summary,
  children,
}: {
  title: string;
  empty: boolean;
  summary: string;
  children: ReactElement;
}) {
  return (
    <Card>
      <h2 className="font-heading text-lg text-brand-dark">{title}</h2>
      {empty ? (
        <p className="mt-4 text-sm text-ink-muted">No data yet.</p>
      ) : (
        <div
          role="img"
          aria-label={`${title}. ${summary}`}
          className="mt-4 h-64"
        >
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
