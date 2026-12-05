import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { OverflowMenu } from "@/components/ui/OverflowMenu";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Textarea } from "@/components/ui/Textarea";
import { formatCurrency, formatStayDate, formatTimestamp } from "@/lib/format";
import {
  availabilityReply,
  inquiryStay,
  inquiryUnits,
  unitAvailability,
} from "@/lib/inquiryAvailability";
import { categoryLabels } from "@/lib/inquiryLabels";
import { isOpen, needsReply } from "@/lib/inquiryState";
import { SECURITY_DEPOSIT } from "@/lib/policies";
import type {
  Inquiry,
  InquiryReply,
  InquiryStatus,
  Reservation,
  Unit,
} from "@/lib/types";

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
  onStatus: (status: InquiryStatus) => void;
  onDelete: () => void;
};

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
  onStatus,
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
        <div className="flex flex-wrap items-center gap-2">
          <Badge>
            {categoryLabels[inquiry.category ?? "general_question"]}
          </Badge>
          {needsReply(inquiry.status, replies) && (
            <Badge variant="warning">Needs reply</Badge>
          )}
          <StatusBadge status={isOpen(inquiry.status) ? "open" : "resolved"} />
          <OverflowMenu
            label={`More actions for inquiry from ${guestName}`}
            items={[
              {
                label: "Delete inquiry",
                disabled: busy,
                onSelect: onDelete,
              },
            ]}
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
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              onStatus(isOpen(inquiry.status) ? "resolved" : "in_progress")
            }
          >
            {isOpen(inquiry.status) ? "Mark resolved" : "Reopen"}
          </Button>
        </div>
      </form>

      {inquiry.category_source === "auto" && (
        <p className="text-xs text-ink-muted">
          {inquiry.matched_keywords.length
            ? `Sorted automatically. Matched: ${inquiry.matched_keywords.join(", ")}`
            : "No keyword matched, so it is filed as a general question."}
        </p>
      )}
    </li>
  );
}
