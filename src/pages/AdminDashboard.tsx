import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard } from "@/components/admin/ChartCard";
import { OwnerCharts } from "@/components/admin/OwnerCharts";
import { useAuth } from "@/features/auth/useAuth";
import {
  useInquiriesRealtime,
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
import { BrandMark } from "@/components/ui/BrandMark";
import { StayImage } from "@/components/public/StayImage";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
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
} from "@/lib/db";
import { todayManila } from "@/lib/dates";
import { categoryLabels } from "@/lib/inquiryLabels";
import { formatCurrency, formatStayDate } from "@/lib/format";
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
  async function confirm(row: Reservation) {
    let email = "not_needed";
    await act(
      row,
      async () => {
        email = await confirmAndNotify(row.id, row.source);
      },
      "Reservation confirmed.",
    );
    if (email === "not_sent")
      showToast(
        "The booking is saved, but the confirmation email was not sent.",
        "error",
      );
  }
  if (loading)
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full rounded-card" />
      </div>
    );
  if (error && !loaded)
    return (
      <EmptyState
        title="Dashboard data did not load"
        description="Check your staff access and try again."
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
  const pending = reservations.filter((row) => row.status === "pending");
  const openInquiries = inquiries.filter((row) => row.status !== "resolved");
  const confirmed = reservations.filter((row) => row.status === "confirmed");
  const guestStays = confirmed.filter((row) => row.source !== "block");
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
  const guestNames = new Map(
    profiles.map((profile) => [profile.id, profile.full_name || profile.email]),
  );
  const guestName = (row: Reservation) =>
    row.guest_id
      ? (guestNames.get(row.guest_id) ?? "Guest")
      : (row.manual_guest_name ?? "Airbnb guest");
  const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
  const month = monthBounds(today);
  const occupancy = monthMetrics(
    reservations,
    activeUnits.map((unit) => unit.id),
    month.start,
    month.end,
    () => 0,
  ).map((entry) => ({
    unit: unitNames.get(entry.unitId) ?? "Stay",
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
                  header: "Stay",
                  render: (row) => unitNames.get(row.unit_id) ?? "Stay",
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
                      <Badge variant="pending">Awaiting payment</Badge>
                    ),
                },
                {
                  key: "actions",
                  header: "Actions",
                  render: (row) => {
                    const needsPayment =
                      row.source === "staysync" && !row.paid_at;
                    return (
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            disabled={busyId === row.id || needsPayment}
                            aria-describedby={
                              needsPayment ? `lock-${row.id}` : undefined
                            }
                            loading={busyId === row.id}
                            onClick={() => setConfirmTarget(row)}
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="danger"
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
                            className="inline-flex min-h-11 items-center px-2 font-medium text-brand underline"
                          >
                            View
                          </Link>
                        </div>
                        {needsPayment && (
                          <p
                            id={`lock-${row.id}`}
                            className="mt-1 text-sm text-ink-muted"
                          >
                            Record the down payment to unlock Confirm.
                          </p>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </div>
        )}
      </Card>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          as="section"
          aria-labelledby="today-heading"
          className="lg:col-span-2"
        >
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
                      · {unitNames.get(row.unit_id) ?? "Stay"}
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
          <h2
            id="units-heading"
            className="mb-4 font-heading text-xl text-brand-dark"
          >
            Unit status
          </h2>
          <ul className="divide-y divide-rule">
            {activeUnits.map((unit) => {
              const stay = currentStay(unit.id);
              const next = nextStay(unit.id);
              const blockedToday = stay?.source === "block";
              return (
                <li
                  key={unit.id}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="w-16 shrink-0">
                    {unit.image_urls[0] ? (
                      <StayImage
                        src={unit.image_urls[0]}
                        alt=""
                        ratio="thumb"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex aspect-thumb w-full items-center justify-center rounded-image bg-brand-light"
                      >
                        <BrandMark className="h-6 w-auto opacity-30" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-brand-dark">{unit.name}</p>
                      <Badge
                        variant={
                          blockedToday ? "warning" : stay ? "info" : "success"
                        }
                      >
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-current"
                        />
                        {blockedToday
                          ? "Blocked"
                          : stay
                            ? "Occupied"
                            : "Vacant"}
                      </Badge>
                    </div>
                    {stay && (
                      <p className="text-sm text-ink-muted">
                        {!blockedToday && `${guestName(stay)}, `}until{" "}
                        {formatStayDate(stay.check_out)}
                      </p>
                    )}
                    {next && (
                      <p className="text-sm text-ink-muted">
                        Next: {formatStayDate(next.check_in)}
                        {next.source !== "block" && ` · ${guestName(next)}`}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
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
            <YAxis width={70} {...axisProps} />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value) => formatCurrency(Number(value))}
            />
            <Bar
              dataKey="total"
              name="Down payments"
              fill="var(--color-chart-confirmed)"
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
              fill="var(--color-chart-completed)"
            />
          </BarChart>
        </ChartCard>
      </div>
      {isOwner && (
        <OwnerCharts reservations={reservations} units={activeUnits} />
      )}
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => {
          const target = confirmTarget;
          setConfirmTarget(null);
          if (target) void confirm(target);
        }}
        title="Confirm this booking?"
        consequence="The dates are blocked for this stay. StaySync guests also get the confirmation email."
        confirmLabel="Confirm booking"
        cancelLabel="Not yet"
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
