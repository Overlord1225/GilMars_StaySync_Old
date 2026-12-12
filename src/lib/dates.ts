/**
 * Date helpers that work with plain 'YYYY-MM-DD' strings to avoid JS Date
 * timezone shifts. All calendar comparisons use Asia/Manila.
 */

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // UTC+8

/**
 * Today's date in Asia/Manila as 'YYYY-MM-DD'.
 */
export function todayManila(): string {
  return manilaDate(new Date().toISOString());
}

/** The Asia/Manila day of a database timestamp, as 'YYYY-MM-DD'. */
export function manilaDate(timestamp: string): string {
  const manilaTime = new Date(new Date(timestamp).getTime() + MANILA_OFFSET_MS);
  return manilaTime.toISOString().slice(0, 10);
}

/**
 * Add days to a 'YYYY-MM-DD' string (calendar-day safe).
 */
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Earliest bookable check-in: never today (no same-day bookings), at least
 * `minAdvanceDays` ahead.
 */
export function earliestCheckIn(
  minAdvanceDays: number,
  today = todayManila(),
): string {
  return addDays(today, Math.max(1, minAdvanceDays));
}

/**
 * Number of nights between two 'YYYY-MM-DD' dates (check_out - check_in).
 */
export function nightsBetween(checkIn: string, checkOut: string): number {
  const da = new Date(checkIn + "T00:00:00Z").getTime();
  const db = new Date(checkOut + "T00:00:00Z").getTime();
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}

/**
 * Is checkOut after checkIn?
 */
export function isValidRange(checkIn: string, checkOut: string): boolean {
  return checkIn < checkOut;
}

/**
 * Is the given date strictly before today (Manila)?
 */
export function isBeforeToday(date: string): boolean {
  return date < todayManila();
}

/**
 * Is the given date today or earlier (Manila)?
 */
export function isPastDate(date: string): boolean {
  return date < todayManila();
}

/**
 * Format 'YYYY-MM-DD' to a human-readable string.
 */
export function formatDate(date: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Alias of nightsBetween kept for call-site compatibility.
 */
export function diffDays(a: string, b: string): number {
  return nightsBetween(a, b);
}

/**
 * Half-open interval overlap: [aIn, aOut) overlaps [bIn, bOut).
 */
export function isOverlapping(
  aCheckIn: string,
  aCheckOut: string,
  bCheckIn: string,
  bCheckOut: string,
): boolean {
  return aCheckIn < bCheckOut && aCheckOut > bCheckIn;
}

/** A URL value if it is a real 'YYYY-MM-DD' date, else "". */
export function dateParam(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && addDays(value, 0) === value ? value : "";
}

/** "12 months" for long booking windows, "45 days" for short ones. */
export function bookingWindowLabel(days: number): string {
  return days >= 60 ? `${Math.round(days / 30.4)} months` : `${days} days`;
}

export type BookedRange = {
  check_in: string;
  check_out: string;
  stay_type?: string;
  source?: string;
};

/**
 * Overlap, plus the turnover rule: a day tour cannot share a date with another
 * stay's check-out. Blocks have no one checking out. Mirrors the database.
 */
export function rangeUnavailable(
  ranges: BookedRange[],
  checkIn: string,
  checkOut: string,
  stayType: "overnight" | "day_tour" = "overnight",
): boolean {
  return ranges.some(
    (range) =>
      isOverlapping(checkIn, checkOut, range.check_in, range.check_out) ||
      // A day tour has no overnight check-out, so two never turn over.
      (range.source !== "block" &&
        !(stayType === "day_tour" && range.stay_type === "day_tour") &&
        (stayType === "day_tour"
          ? checkIn === range.check_out
          : range.stay_type === "day_tour" && checkOut === range.check_in)),
  );
}

/**
 * How a calendar day relates to the chosen dates. A day tour is stored as
 * [D, D+1) but is one date to the reader, so D+1 is never marked.
 */
export function selectionMark(
  day: string,
  checkIn: string,
  checkOut: string,
  stayType?: string,
): "start" | "end" | "inside" | null {
  if (day === checkIn) return "start";
  if (stayType === "day_tour") return null;
  if (day === checkOut) return "end";
  return checkIn && checkOut && day > checkIn && day < checkOut
    ? "inside"
    : null;
}
