import { useId, useState, type KeyboardEvent } from "react";
import {
  addDays,
  nightsBetween,
  rangeUnavailable,
  selectionMark,
  type BookedRange,
} from "../../lib/dates";
import type { DayInfo } from "../../lib/calendar";
import { formatStayDate } from "../../lib/format";
import { STAY_HOURS } from "../../lib/policies";
import { Select } from "../ui/Select";

type Props = {
  checkIn: string;
  checkOut: string;
  minDate: string;
  /** Latest bookable check-in (booking window). */
  maxDate?: string;
  /** Longest stay in nights. */
  maxNights?: number;
  blockedRanges?: BookedRange[];
  stayType?: "overnight" | "day_tour";
  onChange?: (checkIn: string, checkOut: string) => void;
  /** Staff calendars only: it carries guest names. Never pass it on guest pages. */
  dayInfo?: Map<string, DayInfo>;
  /** A booked or blocked date was clicked; receives the reservation id. */
  onInspect?: (reservationId: string) => void;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const fromDate = (value: string) => new Date(`${value}T00:00:00Z`);
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const monthStart = (value: string) => `${value.slice(0, 7)}-01`;
const shiftMonth = (value: string, amount: number) => {
  const date = fromDate(monthStart(value));
  date.setUTCMonth(date.getUTCMonth() + amount);
  return dateKey(date);
};
const monthTitle = (value: string) =>
  new Intl.DateTimeFormat("en-PH", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(fromDate(value));

export function DateRangePicker({
  checkIn,
  checkOut,
  minDate,
  maxDate,
  maxNights,
  blockedRanges = [],
  stayType,
  onChange,
  dayInfo,
  onInspect,
}: Props) {
  const id = useId();
  const [visibleMonth, setVisibleMonth] = useState(
    monthStart(checkIn || minDate || "2026-01-01"),
  );
  const [activeDate, setActiveDate] = useState(checkIn || minDate);
  const [announcement, setAnnouncement] = useState("");

  const isBooked = (day: string) =>
    blockedRanges.some(
      (range) => day >= range.check_in && day < range.check_out,
    );
  const isRangeBlocked = (start: string, end: string) =>
    rangeUnavailable(blockedRanges, start, end, stayType);
  const dayTour = stayType === "day_tour";
  // A day tour also cannot use the day another stay checks out.
  const isTaken = (day: string) =>
    dayTour ? isRangeBlocked(day, addDays(day, 1)) : isBooked(day);
  const selectingCheckout = !dayTour && Boolean(checkIn && !checkOut);
  const nightCount = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
  // Only a later date can end the range; an earlier one would become check-in.
  const endsRange = (day: string) => selectingCheckout && day > checkIn;

  const tooFar = (day: string) =>
    selectingCheckout
      ? maxNights !== undefined && day > addDays(checkIn, maxNights)
      : maxDate !== undefined && day > maxDate;

  const staff = Boolean(dayInfo);
  // A taken date opens its stay, unless it can end the range being chosen.
  const inspectable = (day: string) => {
    const info = dayInfo?.get(day);
    if (!info || info.kind === "pending") return undefined;
    return endsRange(day) ? undefined : info;
  };

  function chooseDate(day: string) {
    const taken = inspectable(day);
    if (taken) {
      onInspect?.(taken.id);
      return;
    }
    // Picking the check-in date a second time clears the selection.
    if (day === checkIn) {
      onChange?.("", "");
      setActiveDate(day);
      setAnnouncement("Date selection cleared.");
      return;
    }
    if (day < minDate || tooFar(day) || (isTaken(day) && !endsRange(day)))
      return;
    if (dayTour) {
      onChange?.(day, addDays(day, 1));
      setActiveDate(day);
      setAnnouncement(`Day tour date selected: ${formatStayDate(day)}.`);
      return;
    }
    if (!checkIn || checkOut || day < checkIn) {
      onChange?.(day, "");
      setActiveDate(day);
      setAnnouncement(
        `Check-in selected: ${formatStayDate(day)}. Choose a check-out date.`,
      );
      return;
    }
    if (isRangeBlocked(checkIn, day)) {
      setAnnouncement(
        "Those dates include booked nights. Please choose another check-out date.",
      );
      return;
    }
    onChange?.(checkIn, day);
    setActiveDate(day);
    setAnnouncement(
      `${nightsBetween(checkIn, day)} ${nightsBetween(checkIn, day) === 1 ? "night" : "nights"} selected, from ${formatStayDate(checkIn)} to ${formatStayDate(day)}. Check-out is not an included night.`,
    );
  }

  function handleDayKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    day: string,
  ) {
    const shifts: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in shifts) {
      event.preventDefault();
      const direction = shifts[event.key] ?? 0;
      let next = addDays(day, direction);
      for (let attempts = 0; attempts < 730; attempts += 1) {
        if (staff) {
          // Never move onto a disabled day: focus would be lost.
          if (
            next < minDate ||
            (endsRange(next) && isRangeBlocked(checkIn, next))
          )
            next = day;
          break;
        }
        if (next < minDate) {
          next = minDate;
          break;
        }
        const unavailable = endsRange(next)
          ? isRangeBlocked(checkIn, next)
          : isTaken(next);
        if (!unavailable) break;
        next = addDays(next, direction);
      }
      setActiveDate(next);
      if (next.slice(0, 7) !== visibleMonth.slice(0, 7))
        setVisibleMonth(monthStart(next));
      requestAnimationFrame(() =>
        document.getElementById(`${id}-day-${next}`)?.focus(),
      );
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      chooseDate(day);
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (checkIn || checkOut) {
        onChange?.("", "");
        setAnnouncement("Date selection cleared.");
      }
    }
  }

  function renderMonth(value: string) {
    const first = fromDate(monthStart(value));
    const mondayOffset = (first.getUTCDay() + 6) % 7;
    const start = addDays(dateKey(first), -mondayOffset);
    return (
      <section key={value} aria-label={monthTitle(value)} className="min-w-0">
        <h3 className="sr-only">{monthTitle(value)}</h3>
        <div
          aria-label={monthTitle(value)}
          className="grid grid-cols-7 sm:gap-1"
        >
          {WEEKDAYS.map((weekday) => (
            <div
              key={weekday}
              aria-hidden="true"
              className="py-1 text-center text-2xs font-medium text-ink-muted"
            >
              {weekday}
            </div>
          ))}
          {Array.from({ length: 42 }, (_, index) => {
            const day = addDays(start, index);
            const inMonth = day.slice(0, 7) === value.slice(0, 7);
            const mark = selectionMark(day, checkIn, checkOut, stayType);
            const startDay = mark === "start";
            const endDay = mark === "end";
            const bookedRangeDay = isTaken(day);
            const turnoverDay = bookedRangeDay && !isBooked(day);
            const booked = bookedRangeDay && !endDay;
            const inRange = mark === "inside";
            const startLabel = dayTour ? ", day tour date" : ", check-in";
            const blockedByRange =
              endsRange(day) && isRangeBlocked(checkIn, day);
            const info = dayInfo?.get(day);
            const pendingDay = info?.kind === "pending";
            const disabled = inspectable(day)
              ? false
              : day < minDate ||
                tooFar(day) ||
                (bookedRangeDay && !endsRange(day) && !endDay) ||
                blockedByRange;
            const baseLabel = endDay
              ? `${formatStayDate(day)}, check-out, exclusive`
              : blockedByRange
                ? `${formatStayDate(day)}, unavailable because the date range overlaps booked nights`
                : booked
                  ? `${formatStayDate(day)}, ${turnoverDay ? "unavailable, another stay checks out that day" : "booked"}`
                  : `${formatStayDate(day)}${startDay ? startLabel : ""}${inRange ? ", in selected stay" : ""}${disabled && day < minDate ? ", advance booking required" : ""}${tooFar(day) ? ", beyond the booking limit" : ""}`;
            const label = info
              ? `${formatStayDate(day)}, ${info.full}${startDay ? startLabel : ""}${endDay ? ", check-out" : ""}`
              : baseLabel;
            // Days from the neighbouring month stay as empty grid cells: the
            // same date also renders in that month's own grid, and a second
            // button would duplicate its id.
            if (!inMonth) return <div key={day} aria-hidden="true" />;
            return (
              <div key={day}>
                <button
                  id={`${id}-day-${day}`}
                  type="button"
                  tabIndex={activeDate === day ? 0 : -1}
                  disabled={disabled}
                  aria-label={label}
                  title={info ? label : undefined}
                  aria-pressed={startDay || endDay || undefined}
                  onClick={() => chooseDate(day)}
                  onFocus={() => setActiveDate(day)}
                  onKeyDown={(event) => handleDayKeyDown(event, day)}
                  className={`relative flex h-12 w-full flex-col items-center justify-center rounded-control border text-xs tabular-nums transition-colors duration-ui ease-ui focus-visible:z-sticky motion-reduce:transition-none disabled:cursor-not-allowed ${startDay || endDay ? "border-brand bg-brand text-on-fill" : inRange ? "border-brand/15 bg-brand-light text-brand-dark" : pendingDay ? "border-cal-pending bg-cal-pending font-semibold text-on-cal-pending" : booked ? "cal-hatch border-cal-booked bg-cal-booked text-on-cal-booked line-through" : "border-transparent text-ink hover:border-mango hover:bg-mango-light disabled:opacity-45"}`}
                >
                  {new Date(`${day}T00:00:00Z`).getUTCDate()}
                  {info && !startDay && !endDay && (
                    <span
                      aria-hidden="true"
                      className="relative w-full truncate bg-inherit text-2xs leading-none"
                    >
                      {info.short}
                    </span>
                  )}
                  {(startDay || endDay) && (
                    <span
                      aria-hidden="true"
                      className="text-center text-2xs font-bold leading-none"
                    >
                      {endDay ? "Out" : dayTour ? "Day tour" : "In"}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // Month buttons also move the tabbable day into the new month; otherwise no
  // shown day has tabIndex 0 and Tab skips the grid.
  function goToMonth(month: string) {
    setVisibleMonth(month);
    for (let offset = 0; offset < 31; offset += 1) {
      const day = addDays(month, offset);
      if (day.slice(0, 7) !== month.slice(0, 7)) return;
      const unavailable =
        day < minDate ||
        tooFar(day) ||
        (endsRange(day) ? isRangeBlocked(checkIn, day) : isTaken(day));
      if (!unavailable) {
        setActiveDate(day);
        return;
      }
    }
  }

  // One month at a time, chosen from a drop-down. A bounded calendar ends where
  // the last possible check-out falls.
  const monthOptions = Array.from({ length: 24 }, (_, index) =>
    shiftMonth(monthStart(minDate), index),
  ).filter(
    (month) =>
      maxDate === undefined || month <= addDays(maxDate, maxNights ?? 0),
  );
  if (!monthOptions.includes(visibleMonth)) monthOptions.push(visibleMonth);
  return (
    <section aria-label="Choose stay dates" className="space-y-4">
      <div className="space-y-2">
        {staff && (
          <p className="text-sm font-semibold text-ink">
            {dayTour
              ? "Select a date to add a day tour or block it. Select a booked date to see its details."
              : "Select a check-in and check-out date to block them or add a booking. Select a booked date to see its details."}
          </p>
        )}
        <div className="w-52">
          <Select
            id={`${id}-month`}
            className="select-below"
            label="Month"
            value={visibleMonth}
            onChange={(event) => goToMonth(event.target.value)}
          >
            {monthOptions.map((month) => (
              <option key={month} value={month}>
                {monthTitle(month)}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {renderMonth(visibleMonth)}
      <ul
        className="grid gap-2 border-t border-rule pt-3 text-xs text-ink-muted sm:grid-cols-2"
        aria-label="Calendar legend"
      >
        {[
          {
            swatch: "border-brand bg-brand",
            name: "Selected",
            detail: dayTour
              ? "your day tour date"
              : "your check-in and check-out dates",
          },
          {
            swatch: "cal-hatch border-cal-booked bg-cal-booked",
            name: "Booked or blocked",
            detail: dayTour
              ? "not available, including a day another stay checks out"
              : "not available",
          },
          staff
            ? {
                swatch: "border-cal-pending bg-cal-pending",
                name: "Pending request",
                detail: "awaiting down payment; dates are still open",
              }
            : {
                swatch: "border-rule-strong bg-paper",
                name: "Faded",
                detail: "too soon or too far ahead to book",
              },
        ].map(({ swatch, name, detail }) => (
          <li key={name} className="flex items-start gap-2">
            <span
              aria-hidden="true"
              className={`mt-0.5 size-4 shrink-0 rounded border ${swatch}`}
            />
            <span>
              <span className="font-semibold text-ink">{name}:</span> {detail}
            </span>
          </li>
        ))}
      </ul>
      <p hidden={staff} className="text-xs leading-5 text-ink-muted">
        {minDate ? `Earliest date: ${formatStayDate(minDate)}.` : ""}
        {!dayTour &&
          maxNights !== undefined &&
          ` Stays can be up to ${maxNights} nights.`}
      </p>
      <p
        aria-live="polite"
        className="min-h-5 text-sm font-medium text-brand-dark"
      >
        {dayTour
          ? checkIn
            ? `Day tour: ${formatStayDate(checkIn)}, ${STAY_HOURS.day_tour}.`
            : "Choose your day tour date."
          : nightCount > 0
            ? `${nightCount} ${nightCount === 1 ? "night" : "nights"}: ${formatStayDate(checkIn)} to ${formatStayDate(checkOut)} (check-out not included)`
            : checkIn
              ? `Check-in: ${formatStayDate(checkIn)}. Now choose check-out.`
              : "Choose a check-in date, then a check-out date."}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
