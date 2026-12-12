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

/** True when a confirmed booking or block already holds the pending row's dates. */
export function datesTaken(row: Reservation, rows: Reservation[]) {
  if (row.status !== "pending") return false;
  return rows.some((other) => {
    if (other.status !== "confirmed" || other.unit_id !== row.unit_id)
      return false;
    if (
      isOverlapping(
        row.check_in,
        row.check_out,
        other.check_in,
        other.check_out,
      )
    )
      return true;
    // A day tour cannot share a turnover day with an overnight stay.
    if (other.source === "block") return false;
    const rowTour = row.stay_type === "day_tour";
    if (rowTour === (other.stay_type === "day_tour")) return false;
    return rowTour
      ? other.check_out === row.check_in
      : row.check_out === other.check_in;
  });
}
