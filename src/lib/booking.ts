import type { Reservation } from "./types";

/** Short code shown to guests; the webhook function builds the same one. */
export function bookingCode(id: string): string {
  return `GM-${id.slice(0, 8).toUpperCase()}`;
}

export const BOOKING_STEPS = [
  "requested",
  "paid",
  "confirmed",
  "completed",
] as const;
export type BookingStep = (typeof BOOKING_STEPS)[number];

export function bookingStep(row: Reservation): BookingStep | null {
  if (row.status === "rejected" || row.status === "cancelled") return null;
  if (row.status !== "pending") return row.status;
  return row.paid_at ? "paid" : "requested";
}

/** The guest's soonest open stay; a confirmed one wins over a request. */
export function nextStay(
  rows: Reservation[],
  today: string,
): Reservation | undefined {
  const open = rows
    .filter(
      (row) =>
        (row.status === "pending" || row.status === "confirmed") &&
        row.check_out > today,
    )
    .sort((a, b) => a.check_in.localeCompare(b.check_in));
  return open.find((row) => row.status === "confirmed") ?? open[0];
}
