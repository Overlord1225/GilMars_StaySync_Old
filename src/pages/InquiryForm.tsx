import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { buttonClass } from "../components/ui/buttonStyles";
import { useAuth } from "../features/auth/useAuth";
import { createInquiry } from "../lib/db";
import { dateParam } from "../lib/dates";
import { formatStayDate } from "../lib/format";
import { categoryLabels } from "../lib/inquiryLabels";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { Textarea } from "../components/ui/Textarea";
import { useToast } from "../components/ui/useToast";
import { useUnsavedChangesGuard } from "../hooks/useUnsavedChangesGuard";
import type { Inquiry, InquiryCategory } from "../lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function InquiryForm() {
  const { user } = useAuth();
  const { showToast } = useToast();
  // A booking page links here with the stay and dates the guest was looking at.
  const [searchParams] = useSearchParams();
  const unitParam = searchParams.get("unit") ?? "";
  const unitId = UUID.test(unitParam) ? unitParam : null;
  const checkIn = dateParam(searchParams.get("check_in"));
  const checkOut = dateParam(searchParams.get("check_out"));
  const stub =
    checkIn && checkOut
      ? `About ${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}: `
      : "";
  const [category, setCategory] = useState<InquiryCategory | "">("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState(stub);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sentInquiry, setSentInquiry] = useState<Inquiry | null>(null);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    Boolean((subject.trim() || message !== stub) && !sentInquiry),
    "You have an unsent message. Leave this page and discard it?",
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !category || !message.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const inquiry = await createInquiry({
        guest_id: user.id,
        message: message.trim(),
        subject: subject.trim() || null,
        unit_id: unitId,
        guest_category: category,
        category: null,
        category_source: "auto",
        corrected_at: null,
        corrected_by: null,
        original_category: null,
        matched_keywords: [],
        status: "new",
      });
      setSentInquiry(inquiry);
      showToast("Your message was sent to GilMars.", "success");
    } catch {
      setError(
        "We couldn’t send your message right now. Please try again; your message is still here.",
      );
      showToast("Your message wasn’t sent. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (sentInquiry)
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader
          title="Message sent"
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "My inquiries", href: "/my-inquiries" },
            { label: "Sent" },
          ]}
        />
        <Card className="space-y-4 p-5 sm:p-7">
          <p className="font-semibold text-brand-dark">
            {sentInquiry.subject || "Your message"}
          </p>
          <p className="whitespace-pre-wrap text-sm leading-6 text-ink">
            {sentInquiry.message}
          </p>
          <p className="text-sm text-ink-muted">
            GilMars staff will reply in My inquiries. Check back there for the
            answer.
          </p>
          <Link to="/my-inquiries" className={buttonClass("primary")}>
            View my inquiries
          </Link>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Ask GilMars a question"
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "My inquiries", href: "/my-inquiries" },
          { label: "Ask a question" },
        ]}
      />
      <Card className="p-5 sm:p-7">
        <form onSubmit={(event) => void submit(event)} className="space-y-5">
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
              hint="Include your dates, the stay and group size if relevant. Please don’t include bank or card details."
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
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Link
              to="/my-inquiries"
              className={buttonClass("ghost", "sm:-ml-5")}
            >
              Back to my inquiries
            </Link>
            <Button
              type="submit"
              loading={saving}
              disabled={saving || !category || !message.trim()}
            >
              Send question
            </Button>
          </div>
        </form>
      </Card>
      {unsavedDialog}
    </div>
  );
}
