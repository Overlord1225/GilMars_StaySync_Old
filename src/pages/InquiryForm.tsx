import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AuthLoading } from "../features/auth/ProtectedRoute";
import { roleHome } from "../features/auth/roleRedirect";
import { useAuth } from "../features/auth/useAuth";
import { getActiveUnits, submitInquiry } from "../lib/db";
import { addDays, dateParam, todayManila } from "../lib/dates";
import { categoryLabels } from "../lib/inquiryLabels";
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
import type { InquiryCategory, Unit } from "../lib/types";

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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<InquiryCategory | "">("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    Boolean((subject.trim() || message.trim()) && !sent),
    "You have an unsent message. Leave this page and discard it?",
  );

  useEffect(() => {
    let mounted = true;
    getActiveUnits()
      .then((rows) => {
        // Inquiries are about the two GilMars rooms only.
        if (mounted) setUnits(rows.filter((unit) => unit.is_protected));
      })
      // A failed load leaves the list empty; submitting then asks for a room.
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  if (loading) return <AuthLoading />;
  if (user?.role && user.role !== "guest")
    return <Navigate to={roleHome(user.role)} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!category || !message.trim() || saving) return;
    if (checkOut && (!checkIn || checkOut <= checkIn)) {
      setError("Please choose a check-out date after the check-in date.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await submitInquiry({
        message: message.trim(),
        category,
        subject: subject.trim() || null,
        unitId,
        checkIn,
        checkOut,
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
          : "We couldn’t send your message right now. Please check your details and try again; your message is still here.",
      );
      showToast("Your message wasn’t sent. Please try again.", "error");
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
              ? "GilMars staff will reply in My inquiries. Please check back there for the answer."
              : `Thank you. GilMars staff will contact you at ${email.trim()}.`}
          </p>
          <Link
            to={user ? "/my-inquiries" : "/units"}
            className={buttonClass("primary")}
          >
            {user ? "View my inquiries" : "Our rooms"}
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
            <Input
              id="inquiry-check-in"
              label="Preferred check-in (optional)"
              type="date"
              min={todayManila()}
              value={checkIn}
              onChange={(event) => setCheckIn(event.target.value)}
            />
            <Input
              id="inquiry-check-out"
              label="Preferred check-out (optional)"
              type="date"
              min={addDays(checkIn || todayManila(), 1)}
              value={checkOut}
              onChange={(event) => setCheckOut(event.target.value)}
            />
          </div>
          <Select
            id="inquiry-unit"
            label="Room"
            required
            value={unitId}
            onChange={(event) => setUnitId(event.target.value)}
          >
            <option value="">Select a room</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name}
              </option>
            ))}
          </Select>
          <Select
            id="inquiry-category"
            label="What is this about?"
            required
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as InquiryCategory | "")
            }
          >
            <option value="">Choose one…</option>
            {Object.entries(categoryLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Input
            id="inquiry-subject"
            label="Subject (optional)"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={100}
          />
          <div>
            <Textarea
              id="inquiry-message"
              label="Your message"
              required
              maxLength={1000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              hint="Please include your group size if relevant, and leave out bank or card details."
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
              disabled={saving || !category || !message.trim()}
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
