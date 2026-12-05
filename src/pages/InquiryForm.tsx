import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AuthLoading } from "../features/auth/ProtectedRoute";
import { roleHome } from "../features/auth/roleRedirect";
import { useAuth } from "../features/auth/useAuth";
import { getActiveUnits, submitInquiry } from "../lib/db";
import { addDays, dateParam, todayManila } from "../lib/dates";
import { offersDayTour } from "../lib/pricing";
import { GuestStepper } from "../components/public/GuestStepper";
import { StayTypeToggle } from "../components/public/StayTypeToggle";
import { Button } from "../components/ui/Button";
import { buttonClass } from "../components/ui/buttonStyles";
import { Card } from "../components/ui/Card";
import { Head } from "../components/ui/Head";
import { PageHeader } from "../components/ui/PageHeader";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Textarea } from "../components/ui/Textarea";
import { useToast } from "../components/ui/useToast";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import type { Unit } from "../lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function InquiryForm() {
  const { user, profile, loading } = useAuth();
  const { showToast } = useToast();
  // A booking page links here with the stay and dates the guest was looking at.
  const [searchParams] = useSearchParams();
  const unitParam = searchParams.get("unit") ?? "";
  const [units, setUnits] = useState<Unit[]>([]);
  const [unitId, setUnitId] = useState(UUID.test(unitParam) ? unitParam : "");
  const [checkIn, setCheckIn] = useState(() =>
    dateParam(searchParams.get("check_in")),
  );
  const [checkOut, setCheckOut] = useState(() =>
    dateParam(searchParams.get("check_out")),
  );
  const [dayTourPick, setDayTourPick] = useState<boolean | null>(() => {
    if (searchParams.get("type") === "day_tour") return true;
    return checkIn ? false : null;
  });
  const [guests, setGuests] = useState(
    () => Number(searchParams.get("guests")) || 1,
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [unitsFailed, setUnitsFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    Boolean(message.trim() && !sent),
    "You have an unsent message. Leave this page and discard it?",
  );

  useEffect(() => {
    let mounted = true;
    getActiveUnits()
      .then((rows) => {
        if (mounted) setUnits(rows);
      })
      .catch(() => {
        if (mounted) setUnitsFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) return <AuthLoading />;
  if (user?.role && user.role !== "guest")
    return <Navigate to={roleHome(user.role)} replace />;

  const unit = units.find((item) => item.id === unitId);
  const canDayTour = !unit || offersDayTour(unit);
  const dayTour = canDayTour ? dayTourPick : false;
  const capacity = unit?.capacity ?? 4;
  const guestCount = Math.min(guests, capacity);
  const date = dayTour === null ? "" : checkIn;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim() || !unit || saving) return;
    if (dayTour === false && checkOut && (!date || checkOut <= date)) {
      setError("Please choose a check-out date after the check-in date.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await submitInquiry({
        message: message.trim(),
        unitId,
        stayType: dayTour === null ? null : dayTour ? "day_tour" : "overnight",
        guests: date ? guestCount : null,
        checkIn: date,
        checkOut: dayTour === false ? checkOut : "",
        name: user ? null : name.trim(),
        email: user ? null : email.trim(),
      });
      setSent(true);
      showToast("Your message was sent to GilMars.", "success");
    } catch (cause) {
      const limited = (cause as { code?: string }).code === "54000";
      setError(
        limited
          ? "We have received several inquiries in the past hour. Please try again later."
          : "We were unable to send your message right now. Please check your details and try again. Your message has been kept.",
      );
      showToast("Your message was not sent. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  const breadcrumbs = [{ label: "Home", href: "/" }, { label: "Inquire now" }];

  if (sent)
    return (
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        <PageHeader title="Message sent" breadcrumbs={breadcrumbs} />
        <Card className="space-y-4 p-5 sm:p-7">
          <p className="whitespace-pre-wrap text-sm leading-6 text-ink">
            {message}
          </p>
          <p className="text-sm text-ink-muted">
            {user
              ? "GilMars staff will reply under My inquiries."
              : `Thank you. GilMars staff will contact you at ${email.trim()}.`}
          </p>
          <Link
            to={user ? "/my-inquiries" : "/units"}
            className={buttonClass("primary")}
          >
            {user ? "View my inquiries" : "Our units"}
          </Link>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
      <Head title="Inquire now" />
      <PageHeader title="Inquire now" breadcrumbs={breadcrumbs} />
      <Card className="p-5 sm:p-7">
        <form onSubmit={(event) => void submit(event)} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="inquiry-name"
              label="Name"
              required
              maxLength={100}
              autoComplete="name"
              readOnly={Boolean(user)}
              value={user ? (profile?.full_name ?? "") : name}
              onChange={(event) => setName(event.target.value)}
            />
            <Input
              id="inquiry-email"
              label="Email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              readOnly={Boolean(user)}
              value={user ? (user.email ?? "") : email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <Select
            id="inquiry-unit"
            label="Unit"
            required
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
            error={
              unitsFailed
                ? "The units did not load. Please reload the page."
                : undefined
            }
          >
            <option value="">Choose a unit</option>
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">
              Type of stay (optional)
            </p>
            {canDayTour ? (
              <StayTypeToggle
                dayTour={dayTour}
                onChange={(next) =>
                  setDayTourPick(next === dayTour ? null : next)
                }
              />
            ) : (
              <p className="text-sm text-ink-muted">
                This unit offers overnight stays only.
              </p>
            )}
          </div>
          {dayTour !== null && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="inquiry-check-in"
                label={dayTour ? "Date" : "Check-in"}
                type="date"
                min={todayManila()}
                value={checkIn}
                onChange={(event) => setCheckIn(event.target.value)}
              />
              {!dayTour && (
                <Input
                  id="inquiry-check-out"
                  label="Check-out"
                  type="date"
                  min={addDays(checkIn || todayManila(), 1)}
                  value={checkOut}
                  onChange={(event) => setCheckOut(event.target.value)}
                />
              )}
            </div>
          )}
          {date && (
            <div className="max-w-xs">
              <GuestStepper
                id="inquiry-guests"
                value={guestCount}
                max={capacity}
                onChange={setGuests}
              />
            </div>
          )}
          <div>
            <Textarea
              id="inquiry-message"
              label="Your message"
              required
              maxLength={1000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              hint="Do not include bank or card details."
            />
            <p className="mt-1 text-right text-xs text-ink-muted">
              {message.length}/1,000 characters
            </p>
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
            >
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={saving}
              disabled={saving || !message.trim() || !unit}
            >
              Send inquiry
            </Button>
          </div>
        </form>
      </Card>
      {!user && (
        <p className="text-center text-sm text-ink-muted">
          Have an account?{" "}
          <Link
            to="/login"
            state={{ from: { pathname: "/inquire" } }}
            className="font-medium text-brand underline"
          >
            Sign in to track your inquiry
          </Link>
          .
        </p>
      )}
      {unsavedDialog}
    </div>
  );
}
