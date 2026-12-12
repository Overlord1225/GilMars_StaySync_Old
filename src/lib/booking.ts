import type { Reservation } from "./types";

/** Short code shown to guests; the webhook function builds the same one. */
export function bookingCode(id: string): string {
  return `GM-${id.slice(0, 8).toUpperCase()}`;
}

/** The one line under a reservation: what happens next, if anything. */
export function bookingNote(
  row: Reservation,
  deadline: string | null,
  today?: string,
): string | null {
  switch (row.status) {
    case "pending":
      if (row.paid_at)
        return "Payment verified. GilMars will confirm your booking.";
      if (today && row.check_in < today)
        return "The check-in date has passed, so do not send a payment. If you already paid, contact GilMars.";
      if (row.payment_reference)
        return `GilMars is checking your payment (reference ${row.payment_reference}).`;
      return deadline
        ? `Pay the down payment and send your reference number by ${deadline} (Manila time), or the request expires.`
        : "Pay the down payment to confirm your booking.";
    case "confirmed":
      return "Check-in instructions will be shared by our staff.";
    case "rejected":
      return row.rejection_reason
        ? `Not approved: ${row.rejection_reason}`
        : "Not approved. Please choose other dates or another unit.";
    default:
      return null;
  }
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
