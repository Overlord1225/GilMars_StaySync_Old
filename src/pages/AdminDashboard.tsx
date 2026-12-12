import { PageState } from "@/components/ui/PageState";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard } from "@/components/admin/ChartCard";
import { OwnerCharts } from "@/components/admin/OwnerCharts";
import { useAuth } from "@/features/auth/useAuth";
import {
  useInquiriesRealtime,
  useRefreshOnFocus,
  useReservationsRealtime,
} from "@/hooks/useRealtime";
import { StatStrip } from "@/components/admin/StatStrip";
import {
  axisProps,
  monthTickFor,
  tooltipStyle,
} from "@/components/admin/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import {
  VerifyConfirmDialog,
  type PaymentDetails,
} from "@/components/admin/VerifyConfirmDialog";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { Table } from "@/components/ui/Table";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import {
  confirmAndNotify,
  rejectReservation,
  getAllInquiries,
  getAllProfiles,
  getAllUnits,
  getStaffReservations,
  recordReservationDeposit,
} from "@/lib/db";
import { addDays, todayManila } from "@/lib/dates";
import { earlierReference } from "@/lib/reservationOrder";
import { categoryLabels } from "@/lib/inquiryLabels";
import { formatCurrency, formatStayDate, displayUnitName } from "@/lib/format";
import { isDayTour } from "@/lib/pricing";
import { monthBounds, monthMetrics } from "@/lib/metrics";
import {
  downPaymentsByMonth,
  inquiriesByCategory,
  reservationsByMonth,
} from "@/lib/dashboardStats";
import type { Inquiry, Profile, Reservation, Unit } from "@/lib/types";

export default function AdminDashboard() {
  const { showToast } = useToast();
  const { user } = useAuth();
  // The owner sees the same page, plus business totals.
  const isOwner = user?.role === "super_admin";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Reservation | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<Reservation | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      getStaffReservations(),
      getAllInquiries(),
      getAllUnits(),
      getAllProfiles(),
    ])
      .then(([bookingRows, inquiryRows, unitRows, profileRows]) => {
        if (!active) return;
        setReservations(bookingRows);
        setInquiries(inquiryRows);
        setUnits(unitRows);
        setProfiles(profileRows);
        setError(false);
        setLoaded(true);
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

  useReservationsRealtime(() => setRefresh((value) => value + 1));
  useInquiriesRealtime(() => setRefresh((value) => value + 1));
  useRefreshOnFocus(() => setRefresh((value) => value + 1));

  async function act(
    row: Reservation,
    action: () => Promise<void>,
    success: string,
  ) {
    setBusyId(row.id);
    try {
      await action();
      showToast(success, "success");
      setRefresh((value) => value + 1);
    } catch {
      showToast(
        "The reservation could not be updated. Open it in Reservations to check the details.",
        "error",
      );
    } finally {
      setBusyId(null);
    }
  }
  async function confirm(row: Reservation, payment: PaymentDetails | null) {
    let email = "not_needed";
    let recorded = false;
    let confirmed = false;
    await act(
      row,
      async () => {
        if (payment) {
          await recordReservationDeposit({ reservationId: row.id, ...payment });
          recorded = true;
        }
        email = await confirmAndNotify(row.id, row.source);
        confirmed = true;
      },
      "Reservation confirmed.",
    );
    if (recorded && !confirmed) {
      showToast(
        "The down payment was recorded, but the booking was not confirmed. Check the dates, then reschedule or refund.",
        "error",
      );
      setRefresh((value) => value + 1);
    }
    if (email === "not_sent")
      showToast(
        "The booking is saved, but the confirmation email was not sent.",
        "error",
      );
  }
  if (loading)
    return <PageState title={isOwner ? "Owner dashboard" : "Dashboard"} />;
  if (error && !loaded)
    return (
      <PageState
        title={isOwner ? "Owner dashboard" : "Dashboard"}
        error={{
          title: "Dashboard data did not load",
          description: "Check your staff access and try again.",
          onRetry: () => {
            setError(false);
            setLoading(true);
            setRefresh((value) => value + 1);
          },
        }}
      />
    );

  const today = todayManila();
  const pending = reservations.filter((row) => row.status === "pending");
  const openInquiries = inquiries.filter((row) => row.status !== "resolved");
  const confirmed = reservations.filter((row) => row.status === "confirmed");
  const guestStays = confirmed.filter((row) => row.source !== "block");
  const upcoming = guestStays
    .filter((row) => row.check_out > today)
    .sort((a, b) => a.check_in.localeCompare(b.check_in))
    .slice(0, 10);
  const arrivals = guestStays.filter((row) => row.check_in === today);
  const departures = guestStays.filter((row) => row.check_out === today);
  // Half-open stay: check-out day is free again.
  const currentStay = (unitId: string) =>
    confirmed.find(
      (row) =>
        row.unit_id === unitId &&
        row.check_in <= today &&
        row.check_out > today,
    );
  const nextStay = (unitId: string) =>
    confirmed
      .filter((row) => row.unit_id === unitId && row.check_in > today)
      .sort((a, b) => a.check_in.localeCompare(b.check_in))[0];
  const activeUnits = units.filter((unit) => unit.is_active);
  const occupied = activeUnits.filter((unit) => currentStay(unit.id)).length;
  const blocked = activeUnits.filter(
    (unit) => currentStay(unit.id)?.source === "block",
  ).length;
  const weekAhead = addDays(today, 7);
  // Only rooms that need attention are listed; the rest stay folded.
  const busyUnits = activeUnits.filter((unit) => {
    const next = nextStay(unit.id);
    return currentStay(unit.id) || (next && next.check_in <= weekAhead);
  });
  const quietUnits = activeUnits.filter((unit) => !busyUnits.includes(unit));
  const guestNames = new Map(
    profiles.map((profile) => [profile.id, profile.full_name || profile.email]),
  );
  const guestName = (row: Reservation) =>
    row.guest_id
      ? (guestNames.get(row.guest_id) ?? "Guest")
      : (row.manual_guest_name ?? "Airbnb guest");
  const unitNames = new Map(
    units.map((unit) => [unit.id, displayUnitName(unit.name)]),
  );
  const unitRow = (unit: Unit) => {
    const stay = currentStay(unit.id);
    const next = nextStay(unit.id);
    const isBlocked = stay?.source === "block";
    const lines = [
      stay &&
        `${isBlocked ? "" : `${guestName(stay)}, `}until ${formatStayDate(stay.check_out)}`,
      next &&
        `Next: ${formatStayDate(next.check_in)}${next.source === "block" ? "" : ` · ${guestName(next)}`}`,
    ].filter(Boolean);
    return (
      <li key={unit.id} className="py-2">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 font-medium text-brand-dark">
            {displayUnitName(unit.name)}
          </p>
          <Badge variant={isBlocked ? "warning" : stay ? "info" : "success"}>
            {isBlocked ? "Blocked" : stay ? "Occupied" : "Vacant"}
          </Badge>
        </div>
        {lines.map((line) => (
          <p key={String(line)} className="text-sm text-ink-muted">
            {line}
          </p>
        ))}
      </li>
    );
  };
  const month = monthBounds(today);
  const occupancy = monthMetrics(
    reservations,
    activeUnits.map((unit) => unit.id),
    month.start,
    month.end,
    () => 0,
  ).map((entry) => ({
    unit: unitNames.get(entry.unitId) ?? "Unit",
    percent: entry.occupancyPct,
  }));
  const monthly = reservationsByMonth(
    reservations.filter((row) => row.source !== "block"),
    today,
  ).map((row) => ({ month: row.month, count: row.confirmed + row.completed }));
  const monthTick = monthTickFor(monthly.map((row) => row.month));
  const payments = downPaymentsByMonth(reservations, today);
  const byCategory = inquiriesByCategory(inquiries).map((row) => ({
    label: categoryLabels[row.category],
    count: row.count,
  }));

  return (
    <section className="space-y-6">
      <PageHeader
        title={isOwner ? "Owner dashboard" : "Dashboard"}
        description={`Operations overview for ${formatStayDate(today)}.`}
      />
      <StatStrip
        stats={[
          {
            label: "Occupancy today",
            value: `${occupied} / ${activeUnits.length}`,
            note: "units occupied or blocked",
            to: "/admin/reservations",
          },
          {
            label: "Pending requests",
            value: String(pending.length),
            note: "awaiting review",
            to: "/admin/reservations?status=pending",
          },
          {
            label: "Check-ins and check-outs",
            value: `${arrivals.length} / ${departures.length}`,
            note: "scheduled today",
            to: "/admin/reservations",
          },
          {
            label: "Open inquiries",
            value: String(openInquiries.length),
            note: "not yet resolved",
            to: "/admin/inquiries",
          },
          ...(isOwner
            ? [
                {
                  label: "Confirmed this month",
                  value: String(
                    guestStays.filter((row) =>
                      row.check_in.startsWith(today.slice(0, 7)),
                    ).length,
                  ),
                  note: "by check-in date",
                  to: "/admin/reservations?status=confirmed",
                },
              ]
            : []),
        ]}
      />
      <Card as="section" padded={false} aria-labelledby="pending-heading">
        <h2
          id="pending-heading"
          className="p-5 font-heading text-xl text-brand-dark"
        >
          Pending requests
        </h2>
        {pending.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-muted">
            There are no pending requests.
          </p>
        ) : (
          <div className="px-2 pb-3 sm:px-3">
            <Table
              caption="Pending reservation requests"
              rows={pending}
              getRowKey={(row) => row.id}
              columns={[
                {
                  key: "guest",
                  header: "Guest and dates",
                  render: (row) => (
                    <span>
                      <span className="block font-medium text-brand-dark">
                        {guestName(row)}
                      </span>
                      <span className="text-ink-muted">
                        {isDayTour(row.stay_type)
                          ? `${formatStayDate(row.check_in)} · Day tour`
                          : `${formatStayDate(row.check_in)} to ${formatStayDate(row.check_out)}`}
                      </span>
                    </span>
                  ),
                },
                {
                  key: "stay",
                  header: "Unit",
                  render: (row) => unitNames.get(row.unit_id) ?? "Unit",
                },
                {
                  key: "payment",
                  header: "Down payment",
                  render: (row) =>
                    row.source === "airbnb" ? (
                      <Badge variant="info">Via Airbnb</Badge>
                    ) : row.paid_at ? (
                      <Badge variant="confirmed">Verified</Badge>
                    ) : (
                      <span className="space-y-1">
                        <Badge variant="pending">
                          {row.payment_reference
                            ? "Reference to check"
                            : "Awaiting payment"}
                        </Badge>
                        {row.payment_reference && (
                          <span className="block text-ink-muted">
                            {row.payment_method} · {row.payment_reference}
                          </span>
                        )}
                      </span>
                    ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (row) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        disabled={
                          busyId === row.id ||
                          Boolean(earlierReference(row, reservations, today))
                        }
                        loading={busyId === row.id}
                        onClick={() => setConfirmTarget(row)}
                      >
                        {row.source === "staysync" && !row.paid_at
                          ? "Verify and confirm"
                          : "Confirm"}
                      </Button>
                      <Button
                        variant="dangerOutline"
                        disabled={busyId === row.id}
                        onClick={() => {
                          setRejectNote("");
                          setRejectTarget(row);
                        }}
                      >
                        Reject
                      </Button>
                      <Link
                        to={`/admin/reservations?id=${row.id}`}
                        className={buttonClass("link")}
                      >
                        View
                      </Link>
                      {earlierReference(row, reservations, today) && (
                        <span className="w-full text-sm text-danger-700">
                          Another guest paid first.
                        </span>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Card>
      <Card as="section" aria-labelledby="upcoming-heading">
        <h2
          id="upcoming-heading"
          className="mb-4 font-heading text-xl text-brand-dark"
        >
          Upcoming stays
        </h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-ink-muted">No confirmed stays ahead.</p>
        ) : (
          <ul className="divide-y divide-rule">
            {upcoming.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2"
              >
                <p className="font-medium text-ink">
                  {guestName(row)}
                  <span className="block font-normal text-ink-muted">
                    {unitNames.get(row.unit_id) ?? "Unit"} ·{" "}
                    {isDayTour(row.stay_type)
                      ? `${formatStayDate(row.check_in)} · Day tour`
                      : `${formatStayDate(row.check_in)} to ${formatStayDate(row.check_out)}`}
                  </span>
                </p>
                <Link
                  to={`/admin/reservations?id=${row.id}`}
                  className={buttonClass("link")}
                >
                  View
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card as="section" aria-labelledby="today-heading">
        <h2
          id="today-heading"
          className="mb-4 font-heading text-xl text-brand-dark"
        >
          Today’s check-ins and check-outs
        </h2>
        {arrivals.length + departures.length === 0 ? (
          <p className="text-sm text-ink-muted">
            No check-ins or check-outs today.
          </p>
        ) : (
          <ul className="divide-y divide-rule">
            {[
              ...arrivals.map((row) => ({ label: "Check-in", row })),
              ...departures.map((row) => ({ label: "Check-out", row })),
            ].map(({ label, row }) => (
              <li
                key={`${label}-${row.id}`}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <p className="font-medium text-ink">
                  {guestName(row)}
                  <span className="font-normal text-ink-muted">
                    {" "}
                    · {unitNames.get(row.unit_id) ?? "Unit"}
                    {isDayTour(row.stay_type) && " · Day tour"}
                  </span>
                </p>
                <span className="text-sm text-ink-muted">{label}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card as="section" aria-labelledby="units-heading">
        <h2 id="units-heading" className="font-heading text-xl text-brand-dark">
          Unit status
        </h2>
        <p className="mb-3 text-sm text-ink-muted">
          {occupied - blocked} occupied · {blocked} blocked ·{" "}
          {activeUnits.length - occupied} vacant
        </p>
        <ul className="divide-y divide-rule">{busyUnits.map(unitRow)}</ul>
        {quietUnits.length > 0 && (
          <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand">
              {quietUnits.length} vacant with no arrival this week
            </summary>
            <ul className="divide-y divide-rule">{quietUnits.map(unitRow)}</ul>
          </details>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Bookings per month, last 6 months"
          empty={monthly.every((row) => row.count === 0)}
          summary={monthly
            .map((row) => `${monthTick(row.month)}: ${row.count}`)
            .join(", ")}
        >
          <BarChart data={monthly}>
            <CartesianGrid stroke="var(--color-rule)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthTick} {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar
              dataKey="count"
              name="Bookings"
              fill="var(--color-chart-brand)"
            />
          </BarChart>
        </ChartCard>
        <ChartCard
          title="Occupancy rate this month"
          empty={occupancy.length === 0}
          summary={occupancy
            .map((row) => `${row.unit}: ${row.percent}%`)
            .join(", ")}
        >
          <BarChart data={occupancy} layout="vertical">
            <CartesianGrid stroke="var(--color-rule)" horizontal={false} />
            <XAxis type="number" domain={[0, 100]} unit="%" {...axisProps} />
            <YAxis type="category" dataKey="unit" width={110} {...axisProps} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar
              dataKey="percent"
              name="Occupied %"
              fill="var(--color-chart-brand)"
            />
          </BarChart>
        </ChartCard>
        <ChartCard
          title="Verified down payments, last 6 months"
          empty={payments.every((row) => row.total === 0)}
          summary={payments
            .map(
              (row) => `${monthTick(row.month)}: ${formatCurrency(row.total)}`,
            )
            .join(", ")}
        >
          <BarChart data={payments}>
            <CartesianGrid stroke="var(--color-rule)" vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthTick} {...axisProps} />
            <YAxis
              width={70}
              tickFormatter={(value) => formatCurrency(Number(value))}
              {...axisProps}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => formatCurrency(Number(value))}
            />
            <Bar
              dataKey="total"
              name="Down payments"
              fill="var(--color-chart-money)"
            />
          </BarChart>
        </ChartCard>
        <ChartCard
          title="Inquiries by category, all time"
          empty={inquiries.length === 0}
          summary={byCategory
            .map((row) => `${row.label}: ${row.count}`)
            .join(", ")}
        >
          <BarChart data={byCategory} layout="vertical">
            <CartesianGrid stroke="var(--color-rule)" horizontal={false} />
            <XAxis type="number" allowDecimals={false} {...axisProps} />
            <YAxis type="category" dataKey="label" width={130} {...axisProps} />
            <Tooltip contentStyle={tooltipStyle} />
            <Bar
              dataKey="count"
              name="Inquiries"
              fill="var(--color-chart-brand)"
            />
          </BarChart>
        </ChartCard>
      </div>
      {isOwner && (
        <OwnerCharts reservations={reservations} units={activeUnits} />
      )}
      <VerifyConfirmDialog
        target={confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={(row, payment) => void confirm(row, payment)}
      />
      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={() => {
          const target = rejectTarget;
          setRejectTarget(null);
          if (target)
            void act(
              target,
              () => rejectReservation(target.id, rejectNote.trim()),
              "Reservation rejected.",
            );
        }}
        title="Reject this request?"
        consequence="The guest will see the request as rejected. This cannot be undone."
        confirmLabel="Reject request"
        cancelLabel="Keep pending"
      >
        <Textarea
          id="reject-note"
          label="Reason shown to the guest (optional)"
          maxLength={500}
          rows={3}
          value={rejectNote}
          onChange={(event) => setRejectNote(event.target.value)}
        />
      </ConfirmDialog>
    </section>
  );
}
