import { isOverlapping } from "./dates";
import type { Reservation } from "./types";

/** Upcoming and ongoing stays first (soonest), then the rest (newest first). */
export function sortForStaff(rows: Reservation[], today: string) {
  const upcoming = (row: Reservation) =>
    (row.status === "pending" || row.status === "confirmed") &&
    row.check_out > today;
  return [...rows].sort((a, b) => {
    if (upcoming(a) !== upcoming(b)) return upcoming(a) ? -1 : 1;
    return upcoming(a)
      ? a.check_in.localeCompare(b.check_in)
      : b.check_in.localeCompare(a.check_in);
  });
}

/** Mirrors staff_update_reservation_status: the day a stay may be completed. */
export function completableFrom(row: Reservation) {
  return row.stay_type === "day_tour" ? row.check_in : row.check_out;
}

type Slot = Pick<
  Reservation,
  "unit_id" | "source" | "stay_type" | "check_in" | "check_out"
>;

/** Same unit and dates that cannot both be booked. */
function clashes(row: Slot, other: Slot) {
  if (other.unit_id !== row.unit_id) return false;
  if (
    isOverlapping(row.check_in, row.check_out, other.check_in, other.check_out)
  )
    return true;
  // A day tour cannot share a turnover day with an overnight stay.
  if (other.source === "block") return false;
  const rowTour = row.stay_type === "day_tour";
  if (rowTour === (other.stay_type === "day_tour")) return false;
  return rowTour
    ? other.check_out === row.check_in
    : row.check_out === other.check_in;
}

/** True when a confirmed booking or block already holds the pending row's dates. */
export function datesTaken(row: Reservation, rows: Reservation[]) {
  return (
    row.status === "pending" &&
    rows.some((other) => other.status === "confirmed" && clashes(row, other))
  );
}

/**
 * Mirrors confirm_reservation: the pending request for the same dates whose
 * payment reference arrived before this one's, if any.
 */
export function earlierReference(
  row: Reservation,
  rows: Reservation[],
  today: string,
) {
  const mine = row.reference_submitted_at;
  if (row.status !== "pending" || !mine) return undefined;
  return rows.find(
    (other) =>
      other.id !== row.id &&
      other.status === "pending" &&
      !!other.reference_submitted_at &&
      other.reference_submitted_at < mine &&
      other.check_in >= today &&
      !datesTaken(other, rows) &&
      clashes(row, other),
  );
}

/**
 * Mirrors reject_beaten_requests: the unpaid requests the database rejects when
 * this booking or block is saved.
 */
export function requestsBeatenBy(booking: Slot, rows: Reservation[]) {
  return rows.filter(
    (row) =>
      row.status === "pending" &&
      row.source === "staysync" &&
      !row.paid_at &&
      !row.payment_reference?.trim() &&
      clashes(row, booking),
  );
}
