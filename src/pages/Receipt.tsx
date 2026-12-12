import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/features/auth/useAuth";
import { bookingCode } from "@/lib/booking";
import { getActiveUnits, getReservationsByGuest } from "@/lib/db";
import { formatCurrency, formatStayDate, displayUnitName } from "@/lib/format";
import { CLEANING_FEE, SECURITY_DEPOSIT, STAY_HOURS } from "@/lib/policies";
import { isDayTour } from "@/lib/pricing";
import type { Reservation, Unit } from "@/lib/types";

export default function Receipt() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [data, setData] = useState<{
    row?: Reservation;
    unit?: Unit;
    failed?: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    // RLS returns only this guest's rows.
    Promise.all([getReservationsByGuest(user.id), getActiveUnits()])
      .then(([rows, units]) => {
        const row = rows.find((item) => item.id === id && item.paid_at);
        if (mounted)
          setData({ row, unit: units.find((u) => u.id === row?.unit_id) });
      })
      .catch(() => {
        if (mounted) setData({ failed: true });
      });
    return () => {
      mounted = false;
    };
  }, [user, id, attempt]);

  if (!data)
    return (
      <Skeleton label="Loading receipt" className="h-96 w-full rounded-card" />
    );
  const { row, unit } = data;
  if (!row)
    return (
      <EmptyState
        title={data.failed ? "The receipt did not load" : "No receipt yet"}
        description={
          data.failed
            ? "Please try again."
            : "A receipt appears once your down payment is received."
        }
        action={
          data.failed ? (
            <Button
              variant="outline"
              onClick={() => {
                setData(null);
                setAttempt((value) => value + 1);
              }}
            >
              Try again
            </Button>
          ) : (
            <Link className={buttonClass("outline")} to="/my-bookings">
              My reservations
            </Link>
          )
        }
      />
    );

  // A closed booking owes nothing further.
  const closed = row.status === "cancelled" || row.status === "rejected";
  const total = row.quoted_total;
  const paid = row.deposit_amount ?? 0;
  const dayTour = isDayTour(row.stay_type);
  const lines: [string, string][] = [
    ["Reference code", bookingCode(row.id)],
    ["Unit", unit ? displayUnitName(unit.name) : "GilMars stay"],
    [dayTour ? "Date" : "Check-in", formatStayDate(row.check_in)],
    ...(dayTour
      ? []
      : ([["Check-out", formatStayDate(row.check_out)]] as [string, string][])),
    ["Hours", STAY_HOURS[dayTour ? "day_tour" : "overnight"]],
    ["Guests", String(row.num_guests)],
    [
      "Down payment paid",
      `${formatCurrency(paid)}${row.payment_method ? ` by ${row.payment_method}` : ""}`,
    ],
    ...(total === null
      ? []
      : ([
          ["Stay total", formatCurrency(total)],
          ...(closed
            ? []
            : [
                [
                  "Balance due on or before check-in",
                  formatCurrency(total - paid),
                ],
              ]),
        ] as [string, string][])),
    ["Security deposit at check-in", formatCurrency(SECURITY_DEPOSIT)],
    ["Cleaning fee, only if left dirty", formatCurrency(CLEANING_FEE)],
    [
      "Status",
      {
        pending: "Paid, not confirmed",
        confirmed: "Confirmed",
        completed: "Confirmed",
        cancelled: "Cancelled",
        rejected: "Not approved",
      }[row.status],
    ],
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="no-print">
        <PageHeader
          title="Receipt"
          breadcrumbs={[
            { label: "My reservations", href: "/my-bookings" },
            { label: "Receipt" },
          ]}
        />
      </div>
      <Card>
        <h2 className="font-heading text-2xl text-brand-dark">
          GilMars StaySync
        </h2>
        <dl className="mt-3 divide-y divide-rule">
          {lines.map(([label, value]) => (
            <div
              key={label}
              className="flex flex-wrap justify-between gap-x-5 gap-y-1 py-3 text-sm"
            >
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-right font-medium tabular-nums text-ink">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-ink-muted">
          Payment record. This is not an official tax receipt.
        </p>
      </Card>
      <Button type="button" className="no-print" onClick={() => window.print()}>
        Print receipt
      </Button>
    </div>
  );
}
