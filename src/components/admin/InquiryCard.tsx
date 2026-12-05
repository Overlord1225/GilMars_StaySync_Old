import { useRef } from "react";
import { Link } from "react-router-dom";
import { useDismissDetails } from "@/components/layout/useDismissDetails";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { formatCurrency, formatStayDate, formatTimestamp } from "@/lib/format";
import {
  availabilityReply,
  inquiryStay,
  inquiryUnits,
  unitAvailability,
} from "@/lib/inquiryAvailability";
import { adminStatusLabels, categoryLabels } from "@/lib/inquiryLabels";
import { SECURITY_DEPOSIT } from "@/lib/policies";
import type {
  Inquiry,
  InquiryCategory,
  InquiryReply,
  InquiryStatus,
  Reservation,
  Unit,
} from "@/lib/types";

const categories: InquiryCategory[] = [
  "booking_request",
  "availability_inquiry",
  "general_question",
  "complaint",
];
const statuses: InquiryStatus[] = ["new", "in_progress", "resolved"];

const statusTone: Record<InquiryStatus, string> = {
  new: "bg-warning-50 text-status-pending border-warning-300",
  in_progress: "bg-brand-light text-brand-dark border-brand/20",
  resolved: "bg-success-50 text-status-confirmed border-success-300",
};

type Props = {
  inquiry: Inquiry;
  guestName: string;
  email: string;
  replies: InquiryReply[];
  units: Unit[];
  /** Undefined until reservations load, so no availability is guessed. */
  reservations: Reservation[] | undefined;
  downPayment: number;
  today: string;
  draft: string;
  busy: boolean;
  onDraft: (value: string) => void;
  onReply: () => void;
  onChange: (changes: Partial<Pick<Inquiry, "category" | "status">>) => void;
  onDelete: () => void;
};

function CardMenu({
  label,
  disabled,
  onDelete,
}: {
  label: string;
  disabled: boolean;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useDismissDetails([ref]);
  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`More actions for ${label}`}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-control text-ink-muted transition-colors duration-ui hover:bg-paper hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden="true">•••</span>
      </summary>
      <div className="absolute right-0 top-12 z-dropdown w-44 rounded-card border border-rule bg-surface p-1 shadow-raised">
        <button
          type="button"
          disabled={disabled}
          className="min-h-11 w-full rounded-control px-3 text-left text-sm text-danger-700 hover:bg-danger-50"
          onClick={() => {
            if (ref.current) ref.current.open = false;
            onDelete();
          }}
        >
          Delete inquiry
        </button>
      </div>
    </details>
  );
}

export function InquiryCard({
  inquiry,
  guestName,
  email,
  replies,
  units,
  reservations,
  downPayment,
  today,
  draft,
  busy,
  onDraft,
  onReply,
  onChange,
  onDelete,
}: Props) {
  const stay = inquiryStay(inquiry);
  const dates = stay
    ? `${formatStayDate(stay.checkIn)}${inquiry.preferred_check_out ? ` to ${formatStayDate(stay.checkOut)}` : ""}`
    : null;
  const past = Boolean(stay && stay.checkIn <= today);
  const named = inquiryUnits(inquiry, units);
  const activeUnits = units.filter((unit) => unit.is_active);
  const checked =
    stay && reservations && !past
      ? (named.length ? named : activeUnits).map((unit) => ({
          name: unit.name,
          ...unitAvailability(unit.id, stay, reservations),
        }))
      : [];
  const free = checked.filter((unit) => unit.available).length;

  const template = availabilityReply({
    guestName,
    dates: past ? null : dates,
    units: named.length ? checked : [],
    downPayment: formatCurrency(downPayment),
    securityDeposit: formatCurrency(SECURITY_DEPOSIT),
  });

  const convert = new URLSearchParams();
  const [onlyUnit, ...otherUnits] = named;
  if (onlyUnit && !otherUnits.length) convert.set("unit", onlyUnit.id);
  const prefill = {
    guestName,
    checkIn: past ? "" : (stay?.checkIn ?? ""),
    checkOut: past ? "" : (stay?.checkOut ?? ""),
    notes: `From an inquiry. Email: ${email}`,
  };
  const guestReplied =
    inquiry.status !== "resolved" && Boolean(replies.at(-1)?.from_guest);

  return (
    <li className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="font-heading text-xl text-brand-dark">{guestName}</h2>
          <p className="text-sm text-ink-muted">
            {inquiry.created_at && formatTimestamp(inquiry.created_at)}
            {!inquiry.guest_id && " · No account"}
          </p>
          <p className="break-all text-sm text-ink-muted">{email}</p>
          {dates && (
            <p className="text-sm font-medium text-ink">
              Preferred dates: {dates}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <select
            aria-label={`Status of inquiry from ${guestName}`}
            value={inquiry.status}
            disabled={busy}
            onChange={(event) =>
              onChange({ status: event.target.value as InquiryStatus })
            }
            className={`min-h-11 cursor-pointer rounded-full border px-3 text-xs font-semibold ${statusTone[inquiry.status]}`}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {adminStatusLabels[status]}
              </option>
            ))}
          </select>
          <CardMenu
            label={`inquiry from ${guestName}`}
            disabled={busy}
            onDelete={onDelete}
          />
        </div>
      </div>

      {stay && (
        <div className="flex flex-wrap items-center gap-2" role="status">
          {past ? (
            <Badge>Preferred dates have passed</Badge>
          ) : named.length ? (
            checked.map((unit) => (
              <Badge
                key={unit.name}
                variant={unit.available ? "success" : "rejected"}
              >
                <span aria-hidden="true">{unit.available ? "✓" : "✕"}</span>
                {unit.name} {unit.available ? "available" : "unavailable"}
                {unit.pending > 0 && ` · ${unit.pending} pending`}
              </Badge>
            ))
          ) : (
            reservations && (
              <Badge variant={free ? "success" : "rejected"}>
                {free} of {checked.length} rooms available
              </Badge>
            )
          )}
        </div>
      )}

      <div className="rounded-card bg-paper p-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Guest message{inquiry.subject && ` · ${inquiry.subject}`}
        </p>
        <p className="mt-1 whitespace-pre-wrap text-base font-medium leading-7 text-ink">
          {inquiry.message}
        </p>
      </div>

      {replies.map((reply) => (
        <div key={reply.id} className="rounded-card bg-brand-light p-3 text-sm">
          <p className="text-xs font-semibold text-brand-dark">
            {reply.from_guest ? "Guest" : "Staff reply"} ·{" "}
            {formatTimestamp(reply.created_at)}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-ink">{reply.message}</p>
        </div>
      ))}
      {guestReplied && (
        <p className="text-sm font-medium text-status-pending">
          The guest replied last.
        </p>
      )}

      <div className="max-w-xs">
        <Select
          id={`category-${inquiry.id}`}
          label="Category"
          value={inquiry.category ?? "general_question"}
          disabled={busy}
          onChange={(event) =>
            onChange({ category: event.target.value as InquiryCategory })
          }
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {categoryLabels[category]}
            </option>
          ))}
        </Select>
      </div>

      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          onReply();
        }}
      >
        {inquiry.guest_id && (
          <Textarea
            id={`reply-${inquiry.id}`}
            label="Reply to guest"
            maxLength={2000}
            rows={draft.length > 200 ? 10 : 3}
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {inquiry.guest_id ? (
            <>
              <Button type="submit" disabled={busy || !draft.trim()}>
                Send reply
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  // Never overwrite what staff already typed.
                  onDraft(
                    (draft.trim()
                      ? `${draft.trim()}\n\n${template}`
                      : template
                    ).slice(0, 2000),
                  )
                }
              >
                Insert availability reply
              </Button>
            </>
          ) : (
            <a
              className={buttonClass("outline")}
              href={`mailto:${email}?subject=${encodeURIComponent("Your GilMars inquiry")}&body=${encodeURIComponent(template)}`}
            >
              Reply by email with availability
            </a>
          )}
          <Link
            className={buttonClass("outline")}
            to={`/admin/reservations?${convert.toString()}`}
            state={{ prefill }}
          >
            Convert to reservation
          </Link>
        </div>
      </form>

      {inquiry.category_source === "auto" && (
        <p className="text-xs text-ink-muted">
          {inquiry.matched_keywords.length
            ? `Sorted automatically. Matched: ${inquiry.matched_keywords.join(", ")}`
            : "No keyword matched, so it is filed as a general question."}
        </p>
      )}
      {inquiry.category_source === "admin" && (
        <p className="text-xs text-ink-muted">
          Category updated by Admin
          {inquiry.corrected_at &&
            ` • ${formatTimestamp(inquiry.corrected_at)}`}
          {inquiry.guest_category &&
            inquiry.guest_category !== inquiry.category &&
            ` · Guest chose: ${categoryLabels[inquiry.guest_category]}`}
        </p>
      )}
    </li>
  );
}
