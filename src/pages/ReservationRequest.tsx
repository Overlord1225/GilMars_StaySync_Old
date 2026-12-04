import { useEffect, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../features/auth/useAuth";
import {
  getUnitById,
  getBookingRules,
  createReservationRequest,
  startCheckout,
  getBlockedDateRanges,
} from "../lib/db";
import {
  addDays,
  dateParam,
  earliestCheckIn,
  nightsBetween,
  rangeUnavailable,
  todayManila,
  type BookedRange,
} from "../lib/dates";
import { formatCurrency, formatStayDate } from "../lib/format";
import {
  dayTourRate,
  dayTourTierLines,
  nightlyRate,
  offersDayTour,
  stayTotal,
} from "../lib/pricing";
import {
  CLEANING_DEPOSIT,
  POLICY_VERSION,
  SECURITY_DEPOSIT,
  STAY_HOURS,
} from "../lib/policies";
import { DateRangePicker } from "../components/public/DateRangePicker";
import { GuestStepper } from "../components/public/GuestStepper";
import { StayImage } from "../components/public/StayImage";
import { StayTypeToggle } from "../components/public/StayTypeToggle";
import { PayNowButton } from "../components/public/PayNowButton";
import { bookingCode } from "../lib/booking";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonStyles";
import { Card } from "../components/ui/Card";
import { Checkbox } from "../components/ui/Checkbox";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Skeleton } from "../components/ui/Skeleton";
import { Stepper } from "../components/ui/Stepper";
import { useToast } from "../components/ui/useToast";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import type { BookingRule, Unit } from "../lib/types";

export default function ReservationRequest() {
  const { id: unitId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [rules, setRules] = useState<BookingRule | null>(null);
  const checkInParam = dateParam(searchParams.get("check_in"));
  const checkOutParam = dateParam(searchParams.get("check_out"));
  const guestsParam = /^\d+$/.test(searchParams.get("guests") ?? "")
    ? (searchParams.get("guests") as string)
    : "";
  const [wantsDayTour, setWantsDayTour] = useState(
    searchParams.get("type") === "day_tour",
  );
  const [checkIn, setCheckIn] = useState(checkInParam);
  const [checkOut, setCheckOut] = useState(checkOutParam);
  const [numGuests, setNumGuests] = useState(guestsParam || "1");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(
    Boolean(checkInParam || checkOutParam || guestsParam),
  );
  const [step, setStep] = useState(0);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{
    field: string;
    message: string;
  } | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [discardOpen, setDiscardOpen] = useState(false);
  const navigate = useNavigate();
  const [blocked, setBlocked] = useState<BookedRange[]>([]);
  const [blockedError, setBlockedError] = useState(false);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    hasUnsavedChanges && !requestId,
    "You have an unfinished reservation request. Leave this page and discard it?",
  );

  useEffect(() => {
    if (!unitId || !user) return;
    let mounted = true;
    getUnitById(unitId)
      .then((unitData) => {
        if (mounted) setUnit(unitData);
      })
      .then(() => getBookingRules())
      .then((bookingRules) => {
        if (!mounted) return;
        setRules(bookingRules);
        if (!checkInParam)
          setCheckIn(earliestCheckIn(bookingRules.min_advance_days));
        if (!checkOutParam)
          setCheckOut(
            addDays(earliestCheckIn(bookingRules.min_advance_days), 1),
          );
      })
      .catch(() => {
        if (mounted)
          setError("We couldn’t load the request details. Please try again.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [unitId, user, checkInParam, checkOutParam, retry]);

  useEffect(() => {
    if (!unitId || !user) return;
    let mounted = true;
    getBlockedDateRanges(unitId)
      .then((ranges) => {
        if (mounted) {
          setBlocked(ranges);
          setBlockedError(false);
        }
      })
      .catch(() => {
        if (mounted) setBlockedError(true);
      });
    return () => {
      mounted = false;
    };
  }, [unitId, user, retry]);

  const minAdvanceDays = Math.max(1, rules?.min_advance_days ?? 1);
  const maxAdvanceDays = rules?.max_advance_days ?? 365;
  const maxStayNights = rules?.max_stay_nights ?? 30;
  const minDate = earliestCheckIn(minAdvanceDays);
  const canDayTour = unit ? offersDayTour(unit) : false;
  const isDayTour = wantsDayTour && canDayTour;
  const stayType = isDayTour ? "day_tour" : "overnight";
  const totalNights =
    checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  const guestCount = Math.max(1, Number.parseInt(numGuests, 10) || 1);
  const totalAmount =
    unit && totalNights > 0
      ? stayTotal(unit, guestCount, stayType, totalNights)
      : 0;

  function validate(): { field: string; message: string } | null {
    if (!checkIn)
      return {
        field: "stay-dates",
        message: "Please select a check-in date.",
      };
    if (!checkOut)
      return {
        field: "stay-dates",
        message: "Please select a check-out date.",
      };
    if (checkIn < minDate)
      return {
        field: "stay-dates",
        message: `Check-in must be at least ${minAdvanceDays} ${minAdvanceDays === 1 ? "day" : "days"} from today.`,
      };
    if (checkOut <= checkIn)
      return {
        field: "stay-dates",
        message: "Check-out must be after check-in.",
      };
    if (checkIn > addDays(todayManila(), maxAdvanceDays))
      return {
        field: "stay-dates",
        message: `Check-in can be at most ${maxAdvanceDays} days from today.`,
      };
    if (nightsBetween(checkIn, checkOut) > maxStayNights)
      return {
        field: "stay-dates",
        message: `A stay can be at most ${maxStayNights} ${maxStayNights === 1 ? "night" : "nights"}.`,
      };
    if (rangeUnavailable(blocked, checkIn, checkOut, stayType))
      return {
        field: "stay-dates",
        message:
          "Some of those nights are already booked. Choose different dates.",
      };
    const guests = Number.parseInt(numGuests, 10);
    if (!/^\d+$/.test(numGuests.trim()) || guests < 1)
      return {
        field: "stay-guests",
        message: "Please enter at least one guest.",
      };
    if (unit && guests > unit.capacity)
      return {
        field: "stay-guests",
        message: `This stay fits up to ${unit.capacity} ${unit.capacity === 1 ? "guest" : "guests"}.`,
      };
    return null;
  }

  function showFieldError(problem: { field: string; message: string }) {
    setFieldError(problem);
    setError(null);
    document.getElementById(problem.field)?.focus();
  }

  function continueToReview() {
    const problem = validate();
    if (problem) {
      showFieldError(problem);
      return;
    }
    setFieldError(null);
    setError(null);
    setHasUnsavedChanges(true);
    setStep(1);
  }

  async function submitRequest() {
    if (!unitId || !unit || !user || saving || requestId || !accepted) return;
    const problem = validate();
    if (problem) {
      setStep(0);
      // Fields mount after the step change, so focus on the next frame.
      requestAnimationFrame(() => showFieldError(problem));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await createReservationRequest({
        unitId,
        checkIn,
        checkOut,
        numGuests: Number.parseInt(numGuests, 10),
        stayType,
        termsVersion: POLICY_VERSION,
      });
      setRequestId(id);
      // The request exists now. If the payment page fails, "Pay now" remains.
      try {
        window.location.assign(await startCheckout(id));
      } catch {
        showToast(
          "Your request is saved, but the payment page did not open.",
          "error",
        );
      }
    } catch (cause) {
      const databaseError =
        typeof cause === "object" && cause !== null
          ? (cause as { code?: unknown; message?: unknown })
          : {};
      const text = String(databaseError.message ?? "").toLowerCase();
      // Matches the wording of create_reservation_request's exceptions.
      let message =
        "We couldn’t send your request right now. Please try again; your details are still here.";
      if (
        databaseError.code === "23P01" ||
        text.includes("requested dates are unavailable")
      )
        message =
          "Those dates were just taken. Choose another date range and check availability again.";
      else if (text.includes("unit is unavailable"))
        message =
          "This stay isn’t accepting requests right now. Browse the other stays or ask us a question.";
      else if (text.includes("exceeds unit capacity"))
        message =
          "That’s more guests than this stay can host. Lower the guest count and try again.";
      else if (text.includes("sign in is required"))
        message = "Your session ended. Sign in again to send your request.";
      else if (text.includes("advance"))
        message = `Check-in must be at least ${minAdvanceDays} ${minAdvanceDays === 1 ? "day" : "days"} from today.`;
      else if (text.includes("booking window"))
        message = `Check-in can be at most ${maxAdvanceDays} days from today.`;
      else if (text.includes("day tours are not offered"))
        message =
          "This stay doesn’t offer day tours. Choose an overnight stay.";
      else if (text.includes("maximum number"))
        message = `A stay can be at most ${maxStayNights} ${maxStayNights === 1 ? "night" : "nights"}.`;
      setError(message);
      showToast("The request wasn’t sent. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const retryLoad = () => {
    setError(null);
    setLoading(true);
    setRetry((value) => value + 1);
  };

  if (loading)
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-28 w-full rounded-card" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  if (!unit || !rules || !user)
    return (
      <EmptyState
        title={error ? "Request details didn’t load" : "Stay not found"}
        description={
          error ??
          "This stay could not be found. Browse the other GilMars stays."
        }
        action={
          error ? (
            <Button variant="outline" onClick={retryLoad}>
              Try again
            </Button>
          ) : (
            <Link className={buttonClass("outline")} to="/units">
              Browse stays
            </Link>
          )
        }
      />
    );

  return (
    <div className="mx-auto max-w-6xl space-y-8 py-3 lg:py-6">
      <PageHeader
        title={requestId ? "Almost done" : "Book your stay"}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Choose a room", href: "/units" },
          { label: unit.name, href: `/units/${unitId}` },
          { label: "Book" },
        ]}
      />
      <Stepper
        steps={[{ label: "Your stay" }, { label: "Review and pay" }]}
        currentStep={requestId ? 2 : step}
      />

      {requestId ? (
        <Card className="space-y-5 p-5 sm:p-7">
          <div role="status">
            <h2 className="font-heading text-xl text-brand-dark">
              Pay the down payment to confirm
            </h2>
            <p className="mt-1 text-sm leading-6 text-ink">
              Reference {bookingCode(requestId)}. Your dates aren’t held until
              the payment is received. An unpaid request expires after{" "}
              {rules.pending_expiry_hours} hours.
            </p>
          </div>
          <PayNowButton
            reservationId={requestId}
            amount={rules.deposit_amount}
          />
          <Link className={buttonClass("secondary")} to="/my-bookings">
            View my reservations
          </Link>
        </Card>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-10">
          <Card className="p-5 shadow-raised sm:p-7">
            {step === 0 && (
              <section aria-labelledby="dates-title" className="grid gap-6">
                <div className="space-y-5">
                  <h2
                    id="dates-title"
                    className="font-heading text-2xl text-brand-dark"
                  >
                    Your stay
                  </h2>
                  {canDayTour && (
                    <StayTypeToggle
                      dayTour={wantsDayTour}
                      onChange={(dayTour) => {
                        setWantsDayTour(dayTour);
                        if (dayTour && checkIn)
                          setCheckOut(addDays(checkIn, 1));
                        setHasUnsavedChanges(true);
                        setError(null);
                        setFieldError(null);
                      }}
                    />
                  )}
                  <div id="stay-dates" tabIndex={-1} className="space-y-2">
                    <DateRangePicker
                      checkIn={checkIn}
                      checkOut={checkOut}
                      minDate={minDate}
                      minAdvanceDays={minAdvanceDays}
                      maxDate={addDays(todayManila(), maxAdvanceDays)}
                      maxNights={isDayTour ? 1 : maxStayNights}
                      stayType={stayType}
                      blockedRanges={blocked}
                      onChange={(nextIn, nextOut) => {
                        setCheckIn(nextIn);
                        // Clearing sends "", which has no next day.
                        setCheckOut(
                          isDayTour && nextIn ? addDays(nextIn, 1) : nextOut,
                        );
                        setHasUnsavedChanges(true);
                        setError(null);
                        setFieldError(null);
                      }}
                    />
                    <p className="text-sm text-ink-muted">
                      {STAY_HOURS[stayType]}.
                    </p>
                    {blockedError && (
                      <p className="text-sm text-ink-muted">
                        We couldn’t load booked dates. Staff will check them
                        when they review your request.
                      </p>
                    )}
                    {fieldError?.field === "stay-dates" && (
                      <p role="alert" className="text-sm text-danger-700">
                        {fieldError.message}
                      </p>
                    )}
                  </div>
                  <div className="max-w-xs">
                    <GuestStepper
                      id="stay-guests"
                      value={guestCount}
                      max={unit.capacity}
                      error={
                        fieldError?.field === "stay-guests"
                          ? fieldError.message
                          : undefined
                      }
                      onChange={(next) => {
                        setNumGuests(String(next));
                        setHasUnsavedChanges(true);
                        setError(null);
                        setFieldError(null);
                      }}
                    />
                  </div>
                  <p className="text-sm text-ink-muted">
                    Have a question about this stay?{" "}
                    <Link
                      className="font-medium text-brand underline"
                      to={`/inquire?${new URLSearchParams({ unit: unit.id, check_in: checkIn, check_out: checkOut }).toString()}`}
                    >
                      Send an inquiry
                    </Link>
                    .
                  </p>
                </div>
              </section>
            )}

            {step === 1 && (
              <section aria-labelledby="review-title" className="space-y-5">
                <h2
                  id="review-title"
                  className="font-heading text-2xl text-brand-dark"
                >
                  Review and pay
                </h2>
                <dl className="divide-y divide-rule">
                  <SummaryRow label="Stay" value={unit.name} />
                  <SummaryRow
                    label="Guests"
                    value={`${numGuests} ${Number(numGuests) === 1 ? "guest" : "guests"}`}
                  />
                  {isDayTour ? (
                    <>
                      <SummaryRow
                        label="Type"
                        value="Day tour (no overnight)"
                      />
                      <SummaryRow
                        label="Date"
                        value={formatStayDate(checkIn)}
                      />
                      <SummaryRow
                        label="Day-tour price"
                        value={formatCurrency(dayTourRate(unit, guestCount))}
                      />
                    </>
                  ) : (
                    <>
                      <SummaryRow
                        label="Check-in"
                        value={formatStayDate(checkIn)}
                      />
                      <SummaryRow
                        label="Check-out"
                        value={formatStayDate(checkOut)}
                      />
                      <SummaryRow
                        label="Nights"
                        value={`${totalNights} ${totalNights === 1 ? "night" : "nights"}`}
                      />
                      <SummaryRow
                        label="Price per night"
                        value={formatCurrency(nightlyRate(unit, guestCount))}
                      />
                    </>
                  )}
                  <SummaryRow
                    label={isDayTour ? "Estimated total" : "Estimated stay"}
                    value={formatCurrency(totalAmount)}
                    strong
                  />
                </dl>
                <div className="border-t border-rule pt-5">
                  <h3 className="font-heading text-lg text-brand-dark">
                    Payment
                  </h3>
                  <dl className="divide-y divide-rule">
                    <SummaryRow
                      label="Down payment, paid now"
                      value={formatCurrency(rules.deposit_amount)}
                      strong
                    />
                    <SummaryRow
                      label="Balance, on or before check-in"
                      value={formatCurrency(
                        Math.max(0, totalAmount - rules.deposit_amount),
                      )}
                    />
                    <SummaryRow
                      label="Security deposit, at check-in"
                      value={formatCurrency(SECURITY_DEPOSIT)}
                    />
                    <SummaryRow
                      label="Cleaning deposit, at check-in"
                      value={formatCurrency(CLEANING_DEPOSIT)}
                    />
                  </dl>
                  <p className="mt-2 text-sm leading-6 text-ink-muted">
                    {STAY_HOURS[stayType]}. You pay by GCash or card on
                    PayMongo’s page. Your booking is confirmed as soon as the
                    payment is received.
                  </p>
                </div>
                <p className="text-sm leading-6 text-ink-muted">
                  You can cancel while your request is pending. Once confirmed,
                  a booking can’t be cancelled and the down payment isn’t
                  refunded. See the{" "}
                  <Link
                    className="text-brand underline"
                    to="/cancellation-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    cancellation policy
                  </Link>
                  .
                </p>
                <Checkbox
                  id="accept-terms"
                  checked={accepted}
                  onChange={(event) => setAccepted(event.target.checked)}
                  label={
                    <>
                      I agree to the{" "}
                      <Link
                        className="text-brand underline"
                        to="/terms"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Booking Agreement
                      </Link>{" "}
                      and{" "}
                      <Link
                        className="text-brand underline"
                        to="/privacy"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Privacy Policy
                      </Link>
                      , and understand the{" "}
                      {formatCurrency(rules.deposit_amount)} down payment is
                      non-refundable.
                    </>
                  }
                />
              </section>
            )}

            {step === 0 && (
              <dl
                aria-label="Price so far"
                className="mt-6 divide-y divide-rule rounded-control border border-rule bg-paper px-4 lg:hidden"
              >
                <SummaryRow
                  label={isDayTour ? "Estimated total" : "Estimated stay"}
                  value={totalNights > 0 ? formatCurrency(totalAmount) : "—"}
                  strong
                />
                <SummaryRow
                  label="Down payment due"
                  value={formatCurrency(rules?.deposit_amount ?? 1000)}
                  strong
                />
              </dl>
            )}

            {error && (
              <p
                role="alert"
                className="mt-5 rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
              >
                {error}
              </p>
            )}
            <div className="mt-7 flex flex-col-reverse gap-2 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {step === 0 ? (
                  <Link
                    to={`/units/${unit.id}`}
                    className={buttonClass("ghost", "sm:-ml-5")}
                  >
                    Back to stay details
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setStep(0);
                    }}
                  >
                    Back
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDiscardOpen(true)}
                >
                  Discard
                </Button>
              </div>
              {step === 0 ? (
                <Button type="button" onClick={continueToReview}>
                  Review details
                </Button>
              ) : (
                <Button
                  type="button"
                  loading={saving}
                  disabled={saving || !accepted}
                  onClick={() => void submitRequest()}
                >
                  Confirm and pay {formatCurrency(rules.deposit_amount)}
                </Button>
              )}
            </div>
          </Card>
          <aside
            aria-label="Your stay summary"
            className="overflow-hidden rounded-card border border-rule bg-surface shadow-soft lg:sticky lg:top-24"
          >
            <StayImage
              src={unit.image_urls[0]}
              alt=""
              ratio="card"
              className="hidden lg:block"
            />
            <div className="p-5">
              <h2 className="font-heading text-2xl text-brand-dark">
                {unit.name}
              </h2>
              <dl className="mt-3 divide-y divide-rule">
                {isDayTour ? (
                  <SummaryRow
                    label="Day-tour price"
                    value={formatCurrency(dayTourRate(unit, guestCount))}
                  />
                ) : (
                  <>
                    <SummaryRow
                      label="Nights"
                      value={totalNights > 0 ? String(totalNights) : "—"}
                    />
                    <SummaryRow
                      label="Per night"
                      value={formatCurrency(nightlyRate(unit, guestCount))}
                    />
                  </>
                )}
                <SummaryRow
                  label={isDayTour ? "Estimated total" : "Estimated stay"}
                  value={totalNights > 0 ? formatCurrency(totalAmount) : "—"}
                  strong
                />
                <SummaryRow
                  label="Down payment due"
                  value={formatCurrency(rules?.deposit_amount ?? 1000)}
                  strong
                />
              </dl>
              <p className="mt-3 text-xs leading-5 text-ink-muted">
                {isDayTour
                  ? `Day-tour rates: ${dayTourTierLines(unit).join(" · ")}.`
                  : "Check-out is the morning you leave, so that night isn’t counted."}
              </p>
            </div>
          </aside>
        </div>
      )}
      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={() => navigate("/units")}
        title="Discard this request?"
        consequence="Your dates and guest count will be lost and nothing will be sent to GilMars."
        confirmLabel="Discard request"
        cancelLabel="Keep editing"
      />
      {unsavedDialog}
    </div>
  );
}

function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 py-3 text-sm">
      <dt className="text-ink-muted">{label}</dt>
      <dd
        className={`text-right tabular-nums ${strong ? "font-semibold text-brand-dark" : "font-medium text-ink"}`}
      >
        {value}
      </dd>
    </div>
  );
}
