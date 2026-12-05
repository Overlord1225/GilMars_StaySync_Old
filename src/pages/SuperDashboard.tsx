import { useEffect, useState } from "react";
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
import { StatStrip } from "@/components/admin/StatStrip";
import {
  axisProps,
  monthTickFor,
  tooltipStyle,
} from "@/components/admin/chartTheme";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  getActiveUnits,
  getAllInquiries,
  getStaffReservations,
} from "@/lib/db";
import {
  confirmedByUnit,
  inquiriesByCategory,
  reservationsByMonth,
  statusSplit,
  STATUSES,
} from "@/lib/dashboardStats";
import { todayManila } from "@/lib/dates";
import { formatStayDate } from "@/lib/format";
import type { Inquiry, Reservation, Unit } from "@/lib/types";

const statusColor: Record<Reservation["status"], string> = {
  pending: "var(--color-chart-pending)",
  confirmed: "var(--color-chart-confirmed)",
  completed: "var(--color-chart-completed)",
  cancelled: "var(--color-chart-cancelled)",
  rejected: "var(--color-chart-rejected)",
};
const statusName = (status: string) =>
  status.charAt(0).toUpperCase() + status.slice(1);
const categoryLabel: Record<string, string> = {
  booking_request: "Booking request",
  availability_inquiry: "Availability",
  general_question: "General",
  complaint: "Concern",
};
// Legend text uses the ink token; only the swatch carries the series colour.
const legendFormatter = (value: string) => (
  <span style={{ color: "var(--color-ink)" }}>{value}</span>
);

// Read-only overview: super admin manages accounts, not day-to-day operations.
export default function SuperDashboard() {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.all([getStaffReservations(), getAllInquiries(), getActiveUnits()])
      .then(([bookingRows, inquiryRows, unitRows]) => {
        if (!active) return;
        setReservations(bookingRows);
        setInquiries(inquiryRows);
        setUnits(unitRows);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  if (loading)
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full rounded-card" />
      </div>
    );
  if (error)
    return (
      <EmptyState
        title="Dashboard data did not load"
        description="Check your access and try again."
        action={
          <Button
            variant="outline"
            onClick={() => {
              setError(false);
              setLoading(true);
              setRefresh((value) => value + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );

  const today = todayManila();
  const month = today.slice(0, 7);
  const occupiedUnits = new Set(
    reservations
      .filter(
        (row) =>
          row.status === "confirmed" &&
          row.source !== "block" &&
          row.check_in <= today &&
          row.check_out > today,
      )
      .map((row) => row.unit_id),
  ).size;
  const stats = [
    {
      label: "Pending requests",
      value: String(
        reservations.filter((row) => row.status === "pending").length,
      ),
      note: "awaiting review",
    },
    {
      label: "Occupancy today",
      value: `${occupiedUnits} / ${units.length}`,
      note: "units occupied",
    },
    {
      label: "Confirmed this month",
      value: String(
        reservations.filter(
          (row) =>
            row.status === "confirmed" &&
            row.source !== "block" &&
            row.check_in.startsWith(month),
        ).length,
      ),
      note: "reservations by check-in date",
    },
    {
      label: "New inquiries",
      value: String(inquiries.filter((row) => row.status === "new").length),
      note: "not yet handled",
    },
  ];
  const monthly = reservationsByMonth(reservations, todayManila());
  const monthTick = monthTickFor(monthly.map((m) => m.month));
  const split = statusSplit(reservations);
  const byCategory = inquiriesByCategory(inquiries).map((row) => ({
    ...row,
    label: categoryLabel[row.category],
  }));
  const byUnit = confirmedByUnit(reservations, units);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Owner dashboard"
        description={`Business overview as of ${formatStayDate(today)}.`}
      />
      <StatStrip stats={stats} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Reservations per month, last 6 months"
          empty={reservations.length === 0}
          summary={monthly
            .map(
              (m) => `${m.month}: ${STATUSES.reduce((n, st) => n + m[st], 0)}`,
            )
            .join(", ")}
        >
          <BarChart data={monthly}>
            <CartesianGrid stroke="var(--color-rule)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthTick} {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} />
            <Tooltip contentStyle={tooltipStyle} />
            <Legend formatter={legendFormatter} />
            {STATUSES.map((st) => (
              <Bar
                key={st}
                dataKey={st}
                name={statusName(st)}
                stackId="s"
                fill={statusColor[st]}
              />
            ))}
          </BarChart>
        </ChartCard>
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
          title="Inquiries by category, all time"
          empty={inquiries.length === 0}
          summary={byCategory.map((r) => `${r.label}: ${r.count}`).join(", ")}
        >
          <BarChart data={byCategory}>
            <CartesianGrid stroke="var(--color-rule)" vertical={false} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar
              dataKey="count"
              name="Inquiries"
              fill="var(--color-chart-brand)"
            />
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
    </section>
  );
}
