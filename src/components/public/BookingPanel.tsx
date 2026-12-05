import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { buttonClass } from "@/components/ui/buttonStyles";
import { DateRangePicker } from "@/components/public/DateRangePicker";
import { GuestStepper } from "@/components/public/GuestStepper";
import { StayTypeToggle } from "@/components/public/StayTypeToggle";
import { addDays, todayManila } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { hasGuestTiers, nightlyRate, offersDayTour } from "@/lib/pricing";
import {
  CLEANING_FEE,
  SECURITY_DEPOSIT,
  STAY_HOURS,
  DEFAULT_DOWN_PAYMENT,
} from "@/lib/policies";
import type { BookingRule, Unit } from "@/lib/types";
import type { Booking } from "@/components/public/useBooking";

/** The booking box on a room page and on Our rooms. */
export function BookingPanel({
  unit,
  rules,
  booking,
  isStaff,
  picker,
  className = "",
}: {
  unit: Unit;
  rules: BookingRule | null;
  booking: Booking;
  isStaff: boolean;
  /** Room selector, on pages that are not already about one room. */
  picker?: ReactNode;
  className?: string;
}) {
  const {
    wantsDayTour,
    isDayTour,
    stayType,
    checkIn,
    checkOut,
    guests,
    setDayTour,
    setDates,
    setGuests,
    blocked,
    blockedLoading,
    blockedError,
    retryBlocked,
    checking,
    checkError,
    canRetry,
    retryCheck,
    available,
    priceEstimate,
    stayLength,
    requestHref,
  } = booking;
  const minAdvance = Math.max(1, rules?.min_advance_days ?? 1);
  const minDate = addDays(todayManila(), minAdvance);
  const deposit = rules?.deposit_amount ?? DEFAULT_DOWN_PAYMENT;

  return (
    <Card
      id="booking-panel"
      className={`space-y-5 p-5 shadow-raised lg:p-6 ${className}`}
    >
      <p className="font-heading text-3xl tabular-nums text-brand-dark">
        {hasGuestTiers(unit) ? "From " : ""}
        {formatCurrency(unit.price_per_night)}
        <span className="font-sans text-sm text-ink-muted"> / night</span>
      </p>
      <h2 className="font-heading text-2xl text-brand-dark">
        Check your dates
      </h2>
      {picker}
      {offersDayTour(unit) ? (
        <StayTypeToggle dayTour={wantsDayTour} onChange={setDayTour} />
      ) : (
        <p className="text-sm text-ink-muted">{STAY_HOURS[stayType]}.</p>
      )}
      <GuestStepper value={guests} max={unit.capacity} onChange={setGuests} />
      <div aria-busy={blockedLoading}>
        <DateRangePicker
          checkIn={checkIn}
          checkOut={checkOut}
          minDate={minDate}
          minAdvanceDays={minAdvance}
          maxDate={addDays(todayManila(), rules?.max_advance_days ?? 365)}
          maxNights={isDayTour ? 1 : (rules?.max_stay_nights ?? 30)}
          stayType={stayType}
          blockedRanges={blocked}
          onChange={setDates}
        />
      </div>
      {blockedError && (
        <p
          role="alert"
          className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
        >
          We were unable to load blocked dates for this stay.{" "}
          <button
            type="button"
            className="font-medium text-brand underline"
            onClick={retryBlocked}
          >
            Retry
          </button>
        </p>
      )}
      <div aria-live="polite" className="space-y-3">
        {checking && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <span
              aria-hidden="true"
              className="inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
            />
            Checking those dates…
          </p>
        )}
        {checkError && (
          <p
            role="alert"
            className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
          >
            {checkError}{" "}
            {canRetry && (
              <button
                type="button"
                className="font-medium text-brand underline"
                onClick={retryCheck}
              >
                Try again
              </button>
            )}
          </p>
        )}
        {available !== null && (
          <div
            className={`rounded-card border p-4 ${available ? "border-success-200 bg-success-50" : "border-warning-200 bg-warning-50"}`}
          >
            <p
              className={`font-semibold ${available ? "text-success-700" : "text-warning-800"}`}
            >
              {available
                ? "These dates are available"
                : "These dates are not available"}
            </p>
            {available ? (
              <div className="mt-2 space-y-1 text-sm text-ink">
                <p>
                  {isDayTour
                    ? "Day tour: "
                    : `${stayLength} × ${formatCurrency(nightlyRate(unit, guests))} = `}
                  <strong>{formatCurrency(priceEstimate)}</strong>
                </p>
                <p>
                  Non-refundable down payment:{" "}
                  <strong>{formatCurrency(deposit)}</strong>
                </p>
                <p>
                  Balance due on or before check-in:{" "}
                  <strong>
                    {formatCurrency(Math.max(0, priceEstimate - deposit))}
                  </strong>
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm leading-5 text-ink">
                Please choose another date range or view another room.
              </p>
            )}
          </div>
        )}
      </div>
      {available && !isStaff && (
        <Link to={requestHref} className={buttonClass("primary", "w-full")}>
          Book this room
        </Link>
      )}
      <details className="group text-sm text-ink-muted">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium text-brand-dark">
          What you pay
          <Plus
            className="size-4 shrink-0 transition-transform duration-ui ease-ui group-open:rotate-45 motion-reduce:transform-none"
            strokeWidth={1.5}
          />
        </summary>
        <p className="pb-2">
          The down payment, by GCash or bank transfer, confirms your stay. At
          check-in you also pay a {formatCurrency(SECURITY_DEPOSIT)} security
          deposit. A {formatCurrency(CLEANING_FEE)} cleaning fee applies only if
          the room is left dirty. See the{" "}
          <Link className="text-brand underline" to="/house-rules">
            house rules
          </Link>
          .
        </p>
      </details>
      {!unit.is_active && (
        <p className="text-sm text-warning-800">
          This stay is not accepting requests right now.
        </p>
      )}
    </Card>
  );
}
