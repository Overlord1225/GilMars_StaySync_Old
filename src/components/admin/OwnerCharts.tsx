import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/admin/ChartCard";
import { axisProps, tooltipStyle } from "@/components/admin/chartTheme";
import { confirmedByUnit, statusSplit } from "@/lib/dashboardStats";
import { displayUnitName } from "@/lib/format";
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
export function OwnerCharts({
  reservations,
  units,
}: {
  reservations: Reservation[];
  units: Unit[];
}) {
  const split = statusSplit(reservations);
  const byUnit = confirmedByUnit(reservations, units).map((row) => ({
    ...row,
    unit: displayUnitName(row.unit),
  }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Reservations by status, all time"
        empty={split.length === 0}
        summary={split
          .map((r) => `${statusName(r.status)}: ${r.count}`)
          .join(", ")}
      >
        {/* Labelled bars: each status is named, not told apart by color. */}
        <BarChart
          data={split.map((r) => ({ ...r, name: statusName(r.status) }))}
          layout="vertical"
        >
          <CartesianGrid stroke="var(--color-rule)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} {...axisProps} />
          <YAxis type="category" dataKey="name" width={90} {...axisProps} />
          <Tooltip contentStyle={tooltipStyle} />
          <Bar dataKey="count" name="Reservations">
            {split.map((r) => (
              <Cell key={r.status} fill={statusColor[r.status]} />
            ))}
          </Bar>
        </BarChart>
      </ChartCard>
      <ChartCard
        title="Confirmed stays per unit, all time"
        empty={byUnit.every((row) => row.count === 0)}
        summary={byUnit.map((r) => `${r.unit}: ${r.count}`).join(", ")}
      >
        <BarChart data={byUnit} layout="vertical">
          <CartesianGrid stroke="var(--color-rule)" horizontal={false} />
          <XAxis type="number" allowDecimals={false} {...axisProps} />
          <YAxis type="category" dataKey="unit" width={130} {...axisProps} />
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
