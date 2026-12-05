import { useEffect, useState } from "react";
import { checkAvailability, getBlockedDateRanges } from "@/lib/db";
import { addDays, dateParam, nightsBetween } from "@/lib/dates";
import { offersDayTour, stayTotal, type StayType } from "@/lib/pricing";
import type { Unit } from "@/lib/types";

/**
 * State of one booking box: stay type, dates, guests, the room's booked dates
 * and the availability answer for the current choice.
 */
export function useBooking(unit: Unit | null, params: URLSearchParams) {
  const [wantsDayTour, setWantsDayTour] = useState(
    params.get("type") === "day_tour",
  );
  const [checkIn, setCheckIn] = useState(() =>
    dateParam(params.get("check_in")),
  );
  const [pickedOut, setCheckOut] = useState(() =>
    dateParam(params.get("check_out")),
  );
  const [pickedGuests, setPickedGuests] = useState(
    Math.max(1, Number(params.get("guests")) || 1),
  );

  const isDayTour = wantsDayTour && Boolean(unit && offersDayTour(unit));
  const stayType: StayType = isDayTour ? "day_tour" : "overnight";
  // A day tour is one date, stored as [D, D+1).
  const checkOut = isDayTour && checkIn ? addDays(checkIn, 1) : pickedOut;
  const guests = Math.min(unit?.capacity ?? pickedGuests, pickedGuests);
  const nights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;

  const unitId = unit?.id ?? "";
  const [blockedRetry, setBlockedRetry] = useState(0);
  const blockedKey = unitId ? `${unitId}:${blockedRetry}` : "";
  const [ranges, setRanges] = useState<{
    key: string;
    rows: { check_in: string; check_out: string }[];
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    if (!unitId) return;
    let mounted = true;
    const key = `${unitId}:${blockedRetry}`;
    getBlockedDateRanges(unitId)
      .then((rows) => {
        if (mounted) setRanges({ key, rows, failed: false });
      })
      .catch(() => {
        if (mounted) setRanges({ key, rows: [], failed: true });
      });
    return () => {
      mounted = false;
    };
  }, [unitId, blockedRetry]);
  const loaded = ranges?.key === blockedKey ? ranges : null;

  const [attempt, setAttempt] = useState(0);
  const checkKey =
    unitId && nights > 0
      ? `${unitId}|${checkIn}|${checkOut}|${stayType}|${attempt}`
      : "";
  const [answer, setAnswer] = useState<{
    key: string;
    available: boolean | null;
  } | null>(null);
  // Availability is checked as soon as the dates are chosen. A reply for an
  // earlier choice carries an old key and is ignored.
  useEffect(() => {
    if (!checkKey) return;
    let mounted = true;
    const [id, start, end, type] = checkKey.split("|") as [
      string,
      string,
      string,
      StayType,
    ];
    checkAvailability(id, start, end, type)
      .then((available) => {
        if (mounted) setAnswer({ key: checkKey, available });
      })
      .catch(() => {
        if (mounted) setAnswer({ key: checkKey, available: null });
      });
    return () => {
      mounted = false;
    };
  }, [checkKey]);
  const current = checkKey && answer?.key === checkKey ? answer : null;
  const failed = current !== null && current.available === null;

  return {
    wantsDayTour,
    isDayTour,
    stayType,
    checkIn,
    checkOut,
    guests,
    setDayTour: setWantsDayTour,
    setDates(start: string, end: string) {
      setCheckIn(start);
      setCheckOut(end);
    },
    setGuests(next: number) {
      setPickedGuests(Math.min(unit?.capacity ?? next, Math.max(1, next)));
    },
    blocked: loaded?.rows ?? [],
    blockedLoading: Boolean(blockedKey) && !loaded,
    blockedError: loaded?.failed ?? false,
    retryBlocked: () => setBlockedRetry((value) => value + 1),
    checking: Boolean(checkKey) && !current,
    checkError: failed
      ? "We were unable to check those dates. Please try again."
      : null,
    canRetry: failed,
    retryCheck: () => setAttempt((value) => value + 1),
    available: current?.available ?? null,
    priceEstimate:
      unit && nights > 0 ? stayTotal(unit, guests, stayType, nights) : 0,
    stayLength: isDayTour
      ? "Day tour"
      : `${nights} ${nights === 1 ? "night" : "nights"}`,
    requestHref: `/reservations/request/${unitId}?check_in=${encodeURIComponent(checkIn)}&check_out=${encodeURIComponent(checkOut)}&guests=${guests}${isDayTour ? "&type=day_tour" : ""}`,
  };
}

export type Booking = ReturnType<typeof useBooking>;
