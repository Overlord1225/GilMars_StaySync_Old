import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Textarea } from "@/components/ui/Textarea";
import { addDays } from "@/lib/dates";
import {
  formatCurrency,
  formatStayDate,
  formatTimestamp,
  displayUnitName,
} from "@/lib/format";
import {
  availabilityReply,
  inquiryStay,
  checkRequest,
  inquiryUnits,
} from "@/lib/inquiryAvailability";
import { categoryLabels } from "@/lib/inquiryLabels";
import { isOpen, needsReply } from "@/lib/inquiryState";
import { SECURITY_DEPOSIT } from "@/lib/policies";
import type {
  BookingRule,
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
  /** Undefined until loaded. */
  rules: BookingRule | undefined;
  today: string;
  /** Undefined until staff type, so the availability text can stand in. */
  draft: string | undefined;
  busy: boolean;
  onDraft: (value: string) => void;
  onReply: (message: string) => void;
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
  rules,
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
  const named = inquiryUnits(inquiry, units);
  const activeUnits = units.filter((unit) => unit.is_active);
  // Staff adjust these when the message says something else than the form did.
  const [edit, setEdit] = useState<{
    checkIn?: string;
    checkOut?: string;
    guests?: string;
    unitId?: string;
    stayType?: "overnight" | "day_tour";
  }>({});
  const stayType =
    edit.stayType ??
    (inquiry.stay_type === "day_tour" ? "day_tour" : "overnight");
  const dayTour = stayType === "day_tour";
  const checkIn = edit.checkIn ?? stay?.checkIn ?? "";
  const checkOut = dayTour
    ? checkIn && addDays(checkIn, 1)
    : (edit.checkOut ?? stay?.checkOut ?? "");
  const guests = edit.guests ?? String(inquiry.guests ?? 2);
  const assumedGuests = !edit.guests && !inquiry.guests;
  const unitId =
    edit.unitId ?? (named.length === 1 ? (named[0]?.id ?? "") : "");
  // "Any room" picked by staff drops the room the guest named.
  const chosen = unitId
    ? activeUnits.filter((unit) => unit.id === unitId)
    : edit.unitId === ""
      ? []
      : named.filter((unit) => unit.is_active);
  const notOffered = named.filter((unit) => !unit.is_active);
  const request =
    checkIn && checkOut && reservations && rules
      ? checkRequest({
          stayType,
          checkIn,
          checkOut,
          guests: Math.max(1, Number(guests) || 1),
          named: chosen,
          rooms: activeUnits,
          rows: reservations,
          rules,
          today,
        })
      : null;

  const template = availabilityReply({
    guestName,
    request,
    downPayment: formatCurrency(downPayment),
    securityDeposit: formatCurrency(SECURITY_DEPOSIT),
  });

  const notReady = Boolean(checkIn && checkOut && !request);
  // A first answer, or one staff just re-checked, starts from the result.
  const suggest =
    request && (replies.length === 0 || Object.keys(edit).length > 0);
  const text = draft ?? (suggest ? template.slice(0, 2000) : "");
  const roomLabel =
    chosen.length === 1 && chosen[0] ? chosen[0].name : "Any unit";
  const summary = request
    ? [
        roomLabel,
        dayTour
          ? `Day tour ${formatStayDate(checkIn)}`
          : `${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}`,
        `${guests} ${guests === "1" ? "guest" : "guests"}${assumedGuests ? " (assumed)" : ""}`,
      ].join(" · ")
    : "Check dates";

  const convert = new URLSearchParams();
  if (chosen.length === 1 && chosen[0]) convert.set("unit", chosen[0].id);
  // Staff may book past the guest rules, so only impossible dates are dropped.
  const usable = checkIn >= today && checkOut > checkIn;
  const prefill = {
    guestName,
    checkIn: usable ? checkIn : "",
    checkOut: usable ? checkOut : "",
    guests,
    stayType,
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
        </div>
      </div>

      <div className="rounded-card bg-paper p-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Guest message{inquiry.subject && ` · ${inquiry.subject}`}
        </p>
        <p className="mt-1 whitespace-pre-wrap text-base font-medium leading-7 text-ink">
          {inquiry.message}
        </p>
      </div>

      <details className="rounded-card border border-rule px-3 py-1">
        <summary className="min-h-11 cursor-pointer py-2 font-medium text-brand-dark">
          {summary}
          <span className="ml-2 text-brand underline">Edit</span>
          {request && (
            <span className="mt-1 flex flex-wrap gap-2" role="status">
              {request.problem ? (
                <Badge variant="warning">Cannot book: {request.problem}</Badge>
              ) : request.rooms.length ? (
                request.rooms.map((room) => (
                  <Badge
                    key={room.id}
                    variant={room.available ? "success" : "rejected"}
                  >
                    <span aria-hidden="true">{room.available ? "✓" : "✕"}</span>
                    {room.name}{" "}
                    {room.available
                      ? `available · ${formatCurrency(room.total)}`
                      : "unavailable"}
                    {room.pending > 0 && ` · ${room.pending} pending`}
                  </Badge>
                ))
              ) : (
                <Badge variant={request.others.length ? "success" : "rejected"}>
                  {request.others.length} of {activeUnits.length} units free
                </Badge>
              )}
            </span>
          )}
        </summary>
        <p className="mb-3 text-sm text-ink-muted">
          Match these to the guest’s message. The reply and the booking use
          them.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Select
            id={`type-${inquiry.id}`}
            label="Stay type"
            value={stayType}
            onChange={(event) =>
              setEdit({
                ...edit,
                stayType:
                  event.target.value === "day_tour" ? "day_tour" : "overnight",
              })
            }
          >
            <option value="overnight">Overnight</option>
            <option value="day_tour">Day tour</option>
          </Select>
          <Input
            id={`in-${inquiry.id}`}
            label={dayTour ? "Date" : "Check-in"}
            type="date"
            min={today}
            value={checkIn}
            onChange={(event) =>
              setEdit({ ...edit, checkIn: event.target.value })
            }
          />
          {!dayTour && (
            <Input
              id={`out-${inquiry.id}`}
              label="Check-out"
              type="date"
              min={checkIn || today}
              value={checkOut}
              onChange={(event) =>
                setEdit({ ...edit, checkOut: event.target.value })
              }
            />
          )}
          <Input
            id={`guests-${inquiry.id}`}
            label="Guests"
            type="number"
            min="1"
            value={guests}
            onChange={(event) =>
              setEdit({ ...edit, guests: event.target.value })
            }
          />
          <Select
            id={`room-${inquiry.id}`}
            label="Unit"
            value={unitId}
            onChange={(event) =>
              setEdit({ ...edit, unitId: event.target.value })
            }
          >
            <option value="">Any unit</option>
            {activeUnits.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {displayUnitName(unit.name)}
              </option>
            ))}
          </Select>
        </div>
        {notOffered.length > 0 && (
          <p className="mt-3 text-sm text-warning-800">
            {notOffered.map((unit) => unit.name).join(", ")} is not taking
            bookings now.
          </p>
        )}
        {notReady && (
          <p className="mt-3 text-sm text-warning-800">
            Availability has not loaded. Refresh the page before replying with
            it.
          </p>
        )}
      </details>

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
          onReply(text);
        }}
      >
        {inquiry.guest_id && (
          <Textarea
            id={`reply-${inquiry.id}`}
            label="Reply to guest"
            maxLength={2000}
            rows={text.length > 200 ? 10 : 3}
            value={text}
            onChange={(event) => onDraft(event.target.value)}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {inquiry.guest_id ? (
            <>
              <Button type="submit" disabled={busy || !text.trim()}>
                Send reply
              </Button>
            </>
          ) : notReady ? null : (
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
          <Button
            type="button"
            variant="dangerOutline"
            className="sm:ml-auto"
            disabled={busy}
            onClick={onDelete}
          >
            Delete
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
