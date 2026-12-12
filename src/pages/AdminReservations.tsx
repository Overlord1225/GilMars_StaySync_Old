import { PageState } from "@/components/ui/PageState";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  VerifyConfirmDialog,
  type PaymentDetails,
} from "@/components/admin/VerifyConfirmDialog";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { sourceLabel } from "@/lib/calendar";
import { friendlyReservationError } from "@/lib/reservationErrors";
import {
  ReservationCalendar,
  type BookingPrefill,
} from "@/components/admin/ReservationCalendar";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import {
  addReservationStaffNote,
  expireStaleRequests,
  confirmReservation,
  getAllProfiles,
  getAllUnits,
  getReservationStaffNotes,
  getStaffReservations,
  recordReservationDeposit,
  rejectReservation,
  rescheduleReservation,
  updateReservationStatus,
  getReviews,
  getEmailedReservationIds,
  sendConfirmationEmail,
  hideReview,
} from "@/lib/db";
import {
  useRefreshOnFocus,
  useReservationsRealtime,
} from "@/hooks/useRealtime";
import {
  completableFrom,
  datesTaken,
  earlierReference,
  sortForStaff,
  requestsBeatenBy,
} from "@/lib/reservationOrder";
import {
  formatCurrency,
  formatStayDate,
  formatTimestamp,
  displayUnitName,
} from "@/lib/format";
import { addDays, manilaDate, nightsBetween, todayManila } from "@/lib/dates";
import { isDayTour } from "@/lib/pricing";
import type {
  Profile,
  Reservation,
  ReservationStaffNote,
  Review,
  Unit,
} from "@/lib/types";
import { DEFAULT_DOWN_PAYMENT } from "@/lib/policies";

type FilterStatus = "all" | Reservation["status"];

const STATUS_OPTIONS: string[] = [
  "pending",
  "confirmed",
  "rejected",
  "cancelled",
  "completed",
];

function urlDate(params: URLSearchParams, key: string) {
  const value = params.get(key) ?? "";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

// Under md each row becomes a stacked card: cells show their heading as a label.
const cellClass =
  "grid grid-cols-[minmax(5rem,35%)_1fr] gap-3 border-b border-rule/70 px-3 py-2.5 before:content-[attr(data-label)] before:text-xs before:font-semibold before:text-ink-muted md:table-cell md:border-0 md:px-4 md:py-3 md:before:hidden";

export default function AdminReservations() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<Reservation[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  // Filters live in the URL so a refresh or shared link keeps them.
  // Hand-edited params fall back to the default instead of hiding every row.
  const [status, setStatus] = useState(() => {
    const value = searchParams.get("status");
    return (
      value && STATUS_OPTIONS.includes(value) ? value : "all"
    ) as FilterStatus;
  });
  const [unitFilter, setUnitFilter] = useState(
    // ?unitId= and ?start= come from old calendar links.
    () => searchParams.get("unit") ?? searchParams.get("unitId") ?? "all",
  );
  const [startDate, setStartDate] = useState(() =>
    urlDate(searchParams, "start"),
  );
  const [sourceFilter, setSourceFilter] = useState(() => {
    const value = searchParams.get("source");
    return value === "staysync" || value === "airbnb" || value === "block"
      ? value
      : "all";
  });
  const [typeFilter, setTypeFilter] = useState<
    "all" | "overnight" | "day_tour"
  >(() => {
    const value = searchParams.get("type");
    return value === "overnight" || value === "day_tour" ? value : "all";
  });
  const [dateFrom, setDateFrom] = useState(() => urlDate(searchParams, "from"));
  const [dateTo, setDateTo] = useState(() => urlDate(searchParams, "to"));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState(() =>
    Math.max(1, Math.floor(Number(searchParams.get("page"))) || 1),
  );
  const [rejectTarget, setRejectTarget] = useState<Reservation | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<Reservation | null>(null);
  const [completeTarget, setCompleteTarget] = useState<Reservation | null>(
    null,
  );
  const [search, setSearch] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState<Reservation | null>(
    null,
  );
  const pinnedId = searchParams.get("id");
  // Sent by "Convert to reservation" in the inbox; kept out of the URL.
  const location = useLocation();
  const [showFilters, setShowFilters] = useState(false);
  const [prefill, setPrefill] = useState(
    () => (location.state as { prefill?: BookingPrefill } | null)?.prefill,
  );
  // The list comes first; the calendar opens on demand or from a link.
  const [calendarOpen, setCalendarOpen] = useState(
    () =>
      searchParams.get("calendar") === "1" ||
      Boolean(prefill) ||
      Boolean(urlDate(searchParams, "start")),
  );

  useEffect(() => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        // Old calendar links; already read into state above.
        for (const key of ["add", "unitId", "start"]) next.delete(key);
        const filters = {
          status,
          unit: unitFilter,
          source: sourceFilter,
          type: typeFilter,
          from: dateFrom,
          to: dateTo,
          page: page > 1 ? String(page) : "",
        };
        for (const [key, value] of Object.entries(filters)) {
          if (value && value !== "all") next.set(key, value);
          else next.delete(key);
        }
        return next.toString() === current.toString() ? current : next;
      },
      { replace: true },
    );
  }, [
    status,
    unitFilter,
    sourceFilter,
    typeFilter,
    dateFrom,
    dateTo,
    page,
    setSearchParams,
  ]);
  const [staffNotes, setStaffNotes] = useState<ReservationStaffNote[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  // Undefined while unknown, so "Email not sent" never shows by mistake.
  const [emailed, setEmailed] = useState<Set<string>>();
  const [hideTarget, setHideTarget] = useState<Review | null>(null);
  const [noteDraft, setNoteDraft] = useState<Record<string, string>>({});
  const [payment, setPayment] = useState<
    Record<string, { method: "GCash" | "Bank transfer"; reference: string }>
  >({});
  const [reschedule, setReschedule] = useState<
    Record<string, { checkIn: string; checkOut: string; reason: string }>
  >({});

  const load = useCallback(async () => {
    try {
      // Housekeeping only: a failure must not block the list from loading.
      await expireStaleRequests().catch(() => 0);
      const [reservations, unitRows, profileRows, noteRows] = await Promise.all(
        [
          getStaffReservations(),
          getAllUnits(),
          getAllProfiles(),
          // Notes are secondary: if they fail, the reservation list still loads.
          getReservationStaffNotes().catch(() => []),
        ],
      );
      const [reviewRows, emailedIds] = await Promise.all([
        getReviews().catch(() => []),
        getEmailedReservationIds().catch(() => undefined),
      ]);
      setReviews(reviewRows);
      setEmailed(emailedIds);
      setError("");
      setRows(reservations);
      setStaffNotes(noteRows);
      setUnits(unitRows);
      setProfiles(profileRows);
    } catch {
      setError(
        "We were unable to load reservation records. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load, refresh]);

  useReservationsRealtime(() => setRefresh((value) => value + 1));
  useRefreshOnFocus(() => setRefresh((value) => value + 1));

  const unitNames = useMemo(
    () => new Map(units.map((unit) => [unit.id, displayUnitName(unit.name)])),
    [units],
  );
  const guestNames = useMemo(
    () =>
      new Map(
        profiles.map((profile) => [
          profile.id,
          profile.full_name || profile.email,
        ]),
      ),
    [profiles],
  );
  const filtered = sortForStaff(rows, todayManila()).filter((row) =>
    // A linked reservation shows whatever the filters say.
    pinnedId
      ? row.id === pinnedId
      : (status === "all" || row.status === status) &&
        (unitFilter === "all" || row.unit_id === unitFilter) &&
        (sourceFilter === "all" || row.source === sourceFilter) &&
        (typeFilter === "all" ||
          (row.source !== "block" &&
            isDayTour(row.stay_type) === (typeFilter === "day_tour"))) &&
        (!dateFrom || row.check_out > dateFrom) &&
        (!dateTo || row.check_in < dateTo) &&
        (!search.trim() ||
          `${guestNames.get(row.guest_id ?? "") ?? ""} ${row.manual_guest_name ?? ""}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())),
  );

  const PAGE_SIZE = 10;
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const pageReservations = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const guestName = (row: Reservation) =>
    row.guest_id
      ? (guestNames.get(row.guest_id) ?? "Guest")
      : (row.manual_guest_name ?? "Airbnb guest");

  // The calendar offers active rooms only, so it must never hold another one.
  const activeUnits = units.filter((unit) => unit.is_active);
  const calendarUnitId =
    activeUnits.find((unit) => unit.id === unitFilter)?.id ??
    activeUnits[0]?.id ??
    "";

  const listRef = useRef<HTMLDivElement>(null);
  function showReservation(id: string) {
    setSearch("");
    setStatus("all");
    setSourceFilter("all");
    setTypeFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("id", id);
        return next;
      },
      { replace: true },
    );
    listRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  /** Undo for a just-created Airbnb booking or block: cancel it again. */
  function undoCreate(id: string) {
    return {
      label: "Undo",
      onClick: () => {
        updateReservationStatus(id, "cancelled")
          .then(() => {
            showToast("Undone.", "success");
            setRefresh((value) => value + 1);
          })
          .catch((cause) =>
            showToast(friendlyReservationError(cause), "error"),
          );
      },
    };
  }

  async function runAction(
    id: string,
    action: () => Promise<void>,
    success: string,
  ): Promise<boolean> {
    setBusyId(id);
    try {
      await action();
      showToast(success, "success");
      setRefresh((value) => value + 1);
      return true;
    } catch (cause) {
      showToast(friendlyReservationError(cause), "error");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  // A failed email never undoes the booking.
  async function confirmAndEmail(
    row: Reservation,
    paymentDetails: PaymentDetails | null,
  ) {
    let recorded = false;
    const confirmed = await runAction(
      row.id,
      async () => {
        if (paymentDetails) {
          await recordReservationDeposit({
            reservationId: row.id,
            ...paymentDetails,
          });
          recorded = true;
        }
        await confirmReservation(row.id);
      },
      "Reservation confirmed.",
    );
    if (!confirmed && recorded) {
      showToast(
        "The down payment was recorded, but the booking was not confirmed. Check the dates, then reschedule or refund.",
        "error",
      );
      setRefresh((value) => value + 1);
    }
    if (confirmed && row.source === "staysync") await sendEmail(row.id);
  }

  async function sendEmail(id: string) {
    setBusyId(`email-${id}`);
    try {
      await sendConfirmationEmail(id);
      showToast("Confirmation email sent.", "success");
    } catch {
      showToast(
        "The booking is saved, but the confirmation email was not sent.",
        "error",
      );
    } finally {
      setBusyId(null);
      setRefresh((value) => value + 1);
    }
  }

  async function savePayment(row: Reservation) {
    // Untouched form: fall back to what the row already shows, like the inputs do.
    const value = payment[row.id] ?? {
      method:
        row.payment_method === "Bank transfer"
          ? ("Bank transfer" as const)
          : ("GCash" as const),
      reference: row.payment_reference ?? "",
    };
    if (!value.reference.trim()) return;
    await runAction(
      row.id,
      () =>
        recordReservationDeposit({
          reservationId: row.id,
          method: value.method,
          reference: value.reference.trim(),
          amount: row.deposit_amount ?? DEFAULT_DOWN_PAYMENT,
        }),
      "Down payment recorded.",
    );
  }

  async function saveNote(row: Reservation) {
    const note = noteDraft[row.id]?.trim();
    if (!note) return;
    setBusyId(`note-${row.id}`);
    try {
      await addReservationStaffNote(row.id, note);
      setNoteDraft((old) => ({ ...old, [row.id]: "" }));
      showToast("Note saved.", "success");
      setRefresh((value) => value + 1);
    } catch {
      showToast("We were unable to save the note. Please try again.", "error");
    } finally {
      setBusyId(null);
    }
  }

  // The database rejects unpaid requests on the new dates; say so before moving.
  function rescheduleConsequence() {
    const base =
      "The stay moves to the new dates and the old dates open up. The reason is added to the record.";
    const draft = rescheduleTarget && reschedule[rescheduleTarget.id];
    if (!rescheduleTarget || !draft) return base;
    const beaten = requestsBeatenBy(
      {
        ...rescheduleTarget,
        check_in: draft.checkIn,
        check_out: draft.checkOut,
      },
      rows,
    ).length;
    return beaten
      ? `${base} It also rejects ${beaten} unpaid ${beaten === 1 ? "request" : "requests"} for the new dates.`
      : base;
  }

  async function saveReschedule(row: Reservation) {
    const value = reschedule[row.id];
    if (!value?.checkIn || !value.checkOut || !value.reason.trim()) return;
    const saved = await runAction(
      row.id,
      () =>
        rescheduleReservation({
          reservationId: row.id,
          checkIn: value.checkIn,
          checkOut: value.checkOut,
          unitId: row.unit_id,
          reason: value.reason.trim(),
        }),
      "Emergency reschedule saved.",
    );
    // Keep the draft when the save failed so staff can correct it.
    if (!saved) return;
    setReschedule((old) => {
      const next = { ...old };
      delete next[row.id];
      return next;
    });
  }

  const moreFilters = [
    typeFilter !== "all",
    unitFilter !== "all",
    sourceFilter !== "all",
    Boolean(search),
    Boolean(dateFrom || dateTo),
  ].filter(Boolean).length;

  if (loading) return <PageState title="Reservations" />;
  if (error)
    return (
      <PageState
        title="Reservations"
        error={{
          title: "Reservations did not load",
          description: error,
          onRetry: () => setRefresh((value) => value + 1),
        }}
      />
    );

  return (
    <section className="space-y-6">
      <PageHeader
        title="Reservations"
        description="Confirm requests, record down payments and manage dates."
        actions={
          <Button
            variant={calendarOpen ? "outline" : "primary"}
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen(!calendarOpen)}
          >
            {calendarOpen ? "Close calendar" : "Add booking or block dates"}
          </Button>
        }
      />
      {calendarOpen && (
        <ReservationCalendar
          key={calendarUnitId}
          units={activeUnits}
          rows={rows}
          unitId={calendarUnitId}
          initialCheckIn={startDate}
          prefill={prefill}
          onUnitChange={(id) => {
            setUnitFilter(id);
            setStartDate("");
            setPage(1);
            setSearchParams(
              (current) => {
                const next = new URLSearchParams(current);
                next.delete("id");
                return next;
              },
              { replace: true },
            );
          }}
          nameOf={guestName}
          onInspect={showReservation}
          onCreated={(id, message) => {
            setPrefill(undefined);
            showToast(message, "success", undoCreate(id));
            setRefresh((value) => value + 1);
          }}
        />
      )}
      <div ref={listRef} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-full max-w-60">
          <Select
            id="filter-status"
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value as FilterStatus)}
          >
            <option value="all">All statuses</option>
            {STATUS_OPTIONS.map((item) => (
              <option key={item} value={item}>
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="outline"
          aria-expanded={showFilters}
          onClick={() => setShowFilters(!showFilters)}
        >
          Filters{moreFilters ? ` (${moreFilters})` : ""}
        </Button>
        <Button
          variant="outline"
          disabled={
            status === "all" &&
            unitFilter === "all" &&
            sourceFilter === "all" &&
            typeFilter === "all" &&
            !dateFrom &&
            !dateTo &&
            !search
          }
          onClick={() => {
            setStatus("all");
            setUnitFilter("all");
            setSourceFilter("all");
            setTypeFilter("all");
            setDateFrom("");
            setDateTo("");
            setSearch("");
            setPage(1);
          }}
        >
          Clear filters
        </Button>
      </div>
      {showFilters && (
        <div className="space-y-3">
          <SegmentedControl
            label="Stay type"
            options={[
              ["all", "All"],
              ["overnight", "Overnight"],
              ["day_tour", "Day tour"],
            ]}
            value={typeFilter}
            onChange={(value) => {
              setTypeFilter(value);
              setPage(1);
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            <Select
              id="filter-unit"
              label="Unit"
              value={unitFilter}
              onChange={(event) => {
                setUnitFilter(event.target.value);
                setStartDate("");
              }}
            >
              <option value="all">All units</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {displayUnitName(unit.name)}
                </option>
              ))}
            </Select>
            <Select
              id="filter-source"
              label="Source"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value)}
            >
              <option value="all">All sources</option>
              <option value="staysync">StaySync</option>
              <option value="airbnb">Airbnb</option>
              <option value="block">Blocked</option>
            </Select>
            <Input
              id="filter-search"
              label="Guest name"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            <Input
              id="filter-from"
              label="From"
              type="date"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
            />
            <Input
              id="filter-to"
              label="To"
              type="date"
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
            />
          </div>
        </div>
      )}
      {pinnedId && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-3 rounded-control border border-rule bg-brand-light p-3 text-sm text-brand-dark"
        >
          Showing one reservation.
          <Button
            variant="link"
            onClick={() =>
              setSearchParams(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.delete("id");
                  return next;
                },
                { replace: true },
              )
            }
          >
            Show all
          </Button>
        </p>
      )}
      {pageReservations.length === 0 ? (
        <EmptyState
          headingLevel={2}
          title={
            rows.length === 0
              ? "No reservations yet"
              : "No reservations match these filters"
          }
        />
      ) : (
        <Card as="section" padded={false} aria-label="Reservations">
          <div>
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Reservations</caption>
              <thead className="sticky top-0 z-sticky hidden border-b border-rule-strong bg-paper text-xs font-semibold text-ink-muted md:table-header-group">
                <tr>
                  {[
                    "Guest and source",
                    "Unit",
                    "Dates",
                    "Payment",
                    "Status",
                    "Actions",
                  ].map((heading) => (
                    <th scope="col" key={heading} className="px-4 py-3">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              {pageReservations.map((row) => {
                const guest = guestName(row);
                const paymentValue = payment[row.id] ?? {
                  method:
                    row.payment_method === "Bank transfer"
                      ? ("Bank transfer" as const)
                      : ("GCash" as const),
                  reference: row.payment_reference ?? "",
                };
                const nextReschedule = reschedule[row.id] ?? {
                  checkIn: row.check_in,
                  checkOut: row.check_out,
                  reason: "",
                };
                const earlier = earlierReference(row, rows, todayManila());
                const nights = nightsBetween(row.check_in, row.check_out);
                const total = row.quoted_total;
                const needsPayment =
                  row.source === "staysync" &&
                  row.status === "pending" &&
                  !row.paid_at;
                const rowNotes = staffNotes.filter(
                  (note) => note.reservation_id === row.id,
                );
                return (
                  <tbody
                    key={row.id}
                    className="mb-3 block rounded-card border border-rule bg-surface md:mb-0 md:table-row-group md:rounded-none md:border-0 md:border-b md:bg-transparent"
                  >
                    <tr className="block align-top md:table-row">
                      <th
                        scope="row"
                        data-label="Guest and source"
                        className={`${cellClass} font-normal`}
                      >
                        <div className="min-w-0">
                          <span className="block font-medium text-brand-dark">
                            {guest}
                          </span>
                          <span className="text-ink-muted">
                            {sourceLabel(row.source)}
                          </span>
                        </div>
                      </th>
                      <td data-label="Unit" className={cellClass}>
                        {unitNames.get(row.unit_id) ?? "Unit"}
                      </td>
                      <td data-label="Dates" className={cellClass}>
                        <div className="min-w-0">
                          {isDayTour(row.stay_type)
                            ? formatStayDate(row.check_in)
                            : `${formatStayDate(row.check_in)} to ${formatStayDate(row.check_out)}`}
                          <span className="block text-ink-muted">
                            {isDayTour(row.stay_type) ? (
                              <Badge variant="info">Day tour</Badge>
                            ) : (
                              `${nights} ${nights === 1 ? "night" : "nights"}`
                            )}{" "}
                            · {row.num_guests}{" "}
                            {row.num_guests === 1 ? "guest" : "guests"}
                          </span>
                          {total !== null && row.source === "staysync" && (
                            <span className="block text-ink-muted">
                              {isDayTour(row.stay_type)
                                ? formatCurrency(total)
                                : `${formatCurrency(total / nights)} / night · ${formatCurrency(total)}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Payment" className={cellClass}>
                        {row.source !== "staysync" ? (
                          <span className="text-ink-muted">
                            {row.source === "airbnb"
                              ? "Via Airbnb"
                              : "No down payment"}
                          </span>
                        ) : row.paid_at ? (
                          <span>
                            Down payment verified
                            <span className="block text-ink-muted">
                              {row.payment_method} · {row.payment_reference}
                            </span>
                          </span>
                        ) : (
                          <span className="text-ink-muted">
                            {row.payment_reference
                              ? `Reference to check: ${row.payment_method} · ${row.payment_reference}`
                              : "Down payment pending"}
                          </span>
                        )}
                      </td>
                      <td data-label="Status" className={cellClass}>
                        <div>
                          <StatusBadge status={row.status} />
                          {datesTaken(row, rows) && (
                            <span className="mt-1 block text-sm text-danger-700">
                              Dates already booked
                              {row.payment_reference ? ": refund" : ""}
                            </span>
                          )}
                        </div>
                      </td>
                      <td
                        data-label="Actions"
                        // Finished rows have no actions: no empty row on phones.
                        className={`${cellClass} ${row.status === "pending" || row.status === "confirmed" ? "" : "max-md:hidden"}`}
                      >
                        <div className="flex flex-wrap gap-2">
                          {row.status === "pending" && (
                            <>
                              <Button
                                disabled={busyId === row.id || Boolean(earlier)}
                                loading={busyId === row.id}
                                onClick={() => setConfirmTarget(row)}
                              >
                                {needsPayment
                                  ? "Verify and confirm"
                                  : "Confirm"}
                              </Button>
                              <Button
                                variant="dangerOutline"
                                disabled={busyId === row.id}
                                onClick={() => {
                                  setRejectNote("");
                                  setRejectTarget(row);
                                }}
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {row.status === "confirmed" && (
                            <>
                              {completableFrom(row) <= todayManila() && (
                                <Button
                                  variant="outline"
                                  disabled={busyId === row.id}
                                  onClick={() => setCompleteTarget(row)}
                                >
                                  Mark completed
                                </Button>
                              )}
                              <Button
                                variant="dangerOutline"
                                disabled={busyId === row.id}
                                onClick={() => setCancelTarget(row)}
                              >
                                Cancel stay
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                    <tr className="block md:table-row">
                      <td
                        colSpan={6}
                        className="block px-3 pb-2 md:table-cell md:px-4"
                      >
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                          {/* The terms record matters while staff review a request. */}
                          {row.terms_accepted_at &&
                            row.status === "pending" && (
                              <p className="text-sm text-ink-muted">
                                Terms accepted{" "}
                                {formatTimestamp(row.terms_accepted_at)},
                                version {row.terms_version}
                              </p>
                            )}
                          {row.status === "confirmed" &&
                            completableFrom(row) > todayManila() && (
                              <p className="text-sm text-ink-muted">
                                Can be marked completed from{" "}
                                {formatStayDate(completableFrom(row))}.
                              </p>
                            )}
                          {earlier && (
                            <p className="basis-full text-sm text-danger-700">
                              {guestName(earlier)} paid for these dates first.
                              Confirm or reject that request before this one.
                            </p>
                          )}
                          {row.notes && (
                            <p className="basis-full text-sm">
                              <span className="text-ink-muted">Notes </span>
                              {row.notes}
                            </p>
                          )}
                          {row.status === "confirmed" &&
                            row.source === "staysync" &&
                            emailed &&
                            (emailed.has(row.id) ? (
                              <p className="text-sm text-ink-muted">
                                Confirmation email sent
                              </p>
                            ) : (
                              <div className="flex flex-wrap items-center gap-3">
                                <p className="text-sm text-ink">
                                  Email not sent
                                </p>
                                <Button
                                  variant="outline"
                                  loading={busyId === `email-${row.id}`}
                                  onClick={() => void sendEmail(row.id)}
                                >
                                  Send confirmation email
                                </Button>
                              </div>
                            ))}
                          {reviews
                            .filter(
                              (review) => review.reservation_id === row.id,
                            )
                            .map((review) => (
                              <div
                                key={review.id}
                                className="flex flex-wrap items-center gap-3 text-sm"
                              >
                                <p>
                                  <span className="text-ink-muted">
                                    Review, {review.rating} out of 5{" "}
                                  </span>
                                  {review.comment}
                                </p>
                                {review.hidden_at ? (
                                  <Badge>Hidden</Badge>
                                ) : (
                                  <Button
                                    variant="outline"
                                    onClick={() => setHideTarget(review)}
                                  >
                                    Hide review
                                  </Button>
                                )}
                              </div>
                            ))}
                          <details className="open:basis-full">
                            <summary className="min-h-11 cursor-pointer py-2 font-medium text-brand">
                              Staff notes ({rowNotes.length})
                            </summary>
                            <p className="mb-2 text-sm text-ink-muted">
                              Only staff can see these. Guests never do.
                            </p>
                            <ul className="mb-3 space-y-1 text-sm">
                              {rowNotes.map((note) => (
                                <li key={note.id}>
                                  <span className="text-ink-muted">
                                    {formatStayDate(
                                      manilaDate(note.created_at),
                                    )}{" "}
                                    · {guestNames.get(note.staff_id) ?? "Staff"}{" "}
                                    ·{" "}
                                  </span>
                                  {note.note}
                                </li>
                              ))}
                            </ul>
                            <Textarea
                              id={`staff-note-${row.id}`}
                              label="Add a note"
                              maxLength={1000}
                              value={noteDraft[row.id] ?? ""}
                              onChange={(event) =>
                                setNoteDraft({
                                  ...noteDraft,
                                  [row.id]: event.target.value,
                                })
                              }
                            />
                            <Button
                              className="mt-2"
                              disabled={!noteDraft[row.id]?.trim()}
                              loading={busyId === `note-${row.id}`}
                              onClick={() => void saveNote(row)}
                            >
                              Save note
                            </Button>
                          </details>
                          {needsPayment && (
                            <>
                              <div className="grid basis-full gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
                                <Select
                                  id={`method-${row.id}`}
                                  label="Payment method"
                                  value={paymentValue.method}
                                  onChange={(event) =>
                                    setPayment({
                                      ...payment,
                                      [row.id]: {
                                        ...paymentValue,
                                        method: event.target.value as
                                          "GCash" | "Bank transfer",
                                      },
                                    })
                                  }
                                >
                                  <option>GCash</option>
                                  <option>Bank transfer</option>
                                </Select>
                                <Input
                                  id={`reference-${row.id}`}
                                  label={`Payment reference (${formatCurrency(row.deposit_amount ?? DEFAULT_DOWN_PAYMENT)})`}
                                  value={paymentValue.reference}
                                  onChange={(event) =>
                                    setPayment({
                                      ...payment,
                                      [row.id]: {
                                        ...paymentValue,
                                        reference: event.target.value,
                                      },
                                    })
                                  }
                                />
                                <Button
                                  disabled={
                                    !paymentValue.reference.trim() ||
                                    busyId === row.id
                                  }
                                  loading={busyId === row.id}
                                  onClick={() => void savePayment(row)}
                                >
                                  Record payment
                                </Button>
                              </div>
                              <p className="basis-full text-sm text-ink-muted">
                                Record here only to save the payment without
                                confirming yet.
                              </p>
                            </>
                          )}
                          {row.status === "confirmed" && (
                            <details className="open:basis-full">
                              <summary className="min-h-11 cursor-pointer py-2 font-medium text-brand">
                                Emergency reschedule
                              </summary>
                              <p className="mb-3 text-sm text-ink-muted">
                                For emergencies such as floods or heavy rain.
                                Add the reason to the record.
                              </p>
                              <div className="grid gap-3 sm:grid-cols-3">
                                <Input
                                  id={`new-in-${row.id}`}
                                  label={
                                    isDayTour(row.stay_type)
                                      ? "New date"
                                      : "New check-in"
                                  }
                                  type="date"
                                  min={todayManila()}
                                  value={nextReschedule.checkIn}
                                  onChange={(event) =>
                                    setReschedule({
                                      ...reschedule,
                                      [row.id]: {
                                        ...nextReschedule,
                                        checkIn: event.target.value,
                                        // A day tour is one date, stored as [D, D+1).
                                        ...(isDayTour(row.stay_type) &&
                                          event.target.value && {
                                            checkOut: addDays(
                                              event.target.value,
                                              1,
                                            ),
                                          }),
                                      },
                                    })
                                  }
                                />
                                {!isDayTour(row.stay_type) && (
                                  <Input
                                    id={`new-out-${row.id}`}
                                    label="New check-out"
                                    type="date"
                                    min={
                                      nextReschedule.checkIn || todayManila()
                                    }
                                    value={nextReschedule.checkOut}
                                    onChange={(event) =>
                                      setReschedule({
                                        ...reschedule,
                                        [row.id]: {
                                          ...nextReschedule,
                                          checkOut: event.target.value,
                                        },
                                      })
                                    }
                                  />
                                )}
                                <Input
                                  id={`reason-${row.id}`}
                                  label="Reason"
                                  value={nextReschedule.reason}
                                  onChange={(event) =>
                                    setReschedule({
                                      ...reschedule,
                                      [row.id]: {
                                        ...nextReschedule,
                                        reason: event.target.value,
                                      },
                                    })
                                  }
                                />
                              </div>
                              {nextReschedule.checkOut <=
                                nextReschedule.checkIn && (
                                <p className="mt-2 text-sm text-danger-700">
                                  Check-out must be after check-in.
                                </p>
                              )}
                              <Button
                                className="mt-3"
                                disabled={
                                  !nextReschedule.reason.trim() ||
                                  nextReschedule.checkOut <=
                                    nextReschedule.checkIn ||
                                  nextReschedule.checkIn < todayManila() ||
                                  (nextReschedule.checkIn === row.check_in &&
                                    nextReschedule.checkOut ===
                                      row.check_out) ||
                                  busyId === row.id
                                }
                                onClick={() => setRescheduleTarget(row)}
                              >
                                Save reschedule
                              </Button>
                            </details>
                          )}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                );
              })}
            </table>
          </div>
        </Card>
      )}
      {pageCount > 1 && (
        <Pagination
          page={currentPage}
          pageCount={pageCount}
          onPageChange={setPage}
          label="reservations"
        />
      )}
      <ConfirmDialog
        open={Boolean(hideTarget)}
        onClose={() => setHideTarget(null)}
        onConfirm={() => {
          const target = hideTarget;
          if (!target) return;
          setHideTarget(null);
          void runAction(
            target.reservation_id,
            () => hideReview(target.id),
            "Review hidden.",
          );
        }}
        title="Hide this review?"
        consequence="It will no longer appear on the unit page. This cannot be undone here."
        confirmLabel="Hide review"
        cancelLabel="Keep review"
      />
      <VerifyConfirmDialog
        target={confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={(row, details) => void confirmAndEmail(row, details)}
      />
      <ConfirmDialog
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        onConfirm={() => {
          const target = completeTarget;
          setCompleteTarget(null);
          if (target)
            void runAction(
              target.id,
              () => updateReservationStatus(target.id, "completed"),
              "Stay marked complete.",
            );
        }}
        title="Mark this stay completed?"
        consequence="Do this after check-out. It cannot be undone."
        confirmLabel="Mark completed"
        tone="primary"
      />
      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        onConfirm={() => {
          const target = rejectTarget;
          setRejectTarget(null);
          if (target)
            void runAction(
              target.id,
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
      <ConfirmDialog
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={() => {
          const target = rescheduleTarget;
          setRescheduleTarget(null);
          if (target) void saveReschedule(target);
        }}
        title="Move this confirmed stay?"
        consequence={rescheduleConsequence()}
        confirmLabel="Move stay"
        tone="primary"
        cancelLabel="Keep dates"
      />
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          const target = cancelTarget;
          setCancelTarget(null);
          if (target)
            void runAction(
              target.id,
              () => updateReservationStatus(target.id, "cancelled"),
              "Reservation cancelled.",
            );
        }}
        title="Cancel this confirmed stay?"
        consequence="The dates will open up again for other guests. This cannot be undone."
        confirmLabel="Cancel stay"
        cancelLabel="Keep stay"
      />
    </section>
  );
}
