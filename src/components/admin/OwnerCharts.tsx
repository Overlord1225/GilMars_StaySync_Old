import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/admin/ChartCard";
import { axisProps, tooltipStyle } from "@/components/admin/chartTheme";
import { confirmedByUnit, statusSplit } from "@/lib/dashboardStats";
import type { Reservation, Unit } from "@/lib/types";

const statusColor: Record<Reservation["status"], string> = {
  pending: "var(--color-chart-pending)",
  confirmed: "var(--color-chart-confirmed)",
  completed: "var(--color-chart-completed)",
  cancelled: "var(--color-chart-cancelled)",
  rejected: "var(--color-chart-rejected)",
};
const statusName = (status: string) =>
  status.charAt(0).toUpperCase() + status.slice(1);
// Legend text uses the ink token; only the swatch carries the series colour.
const legendFormatter = (value: string) => (
  <span style={{ color: "var(--color-ink)" }}>{value}</span>
);

export function OwnerCharts({
  reservations,
  units,
}: {
  reservations: Reservation[];
  units: Unit[];
}) {
  const split = statusSplit(reservations);
  const byUnit = confirmedByUnit(reservations, units);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Reservations by status, all time"
        empty={split.length === 0}
        summary={split
          .map((r) => `${statusName(r.status)}: ${r.count}`)
          .join(", ")}
      >
        <PieChart>
          <Pie
            data={split.map((r) => ({ ...r, name: statusName(r.status) }))}
            dataKey="count"
            nameKey="name"
            innerRadius="55%"
            outerRadius="80%"
          >
            {split.map((r) => (
              <Cell key={r.status} fill={statusColor[r.status]} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend formatter={legendFormatter} />
        </PieChart>
      </ChartCard>
      <ChartCard
        title="Confirmed stays per unit, all time"
        empty={byUnit.every((row) => row.count === 0)}
        summary={byUnit.map((r) => `${r.unit}: ${r.count}`).join(", ")}
      >
        <BarChart data={byUnit} layout="vertical">
          <CartesianGrid stroke="var(--color-rule)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} {...axisProps} />
          <YAxis type="category" dataKey="unit" width={90} {...axisProps} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar
            dataKey="count"
            name="Confirmed"
            fill="var(--color-chart-brand)"
          />
        </BarChart>
      </ChartCard>
    </div>
  );
}
