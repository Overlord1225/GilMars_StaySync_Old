import type { StaffNotification } from "./types";

const TEXT: Record<string, string> = {
  booking_request: "New booking request",
  payment_reference: "Payment reference to check",
  guest_cancelled: "A guest cancelled a request",
  expiring: "An unpaid request expires soon",
  inquiry: "New inquiry",
  complaint: "New concern from a guest",
  inquiry_reply: "A guest replied to an inquiry",
};

export const notificationText = (kind: string) => TEXT[kind] ?? "New activity";

export function notificationLink(
  row: Pick<StaffNotification, "reservation_id" | "inquiry_id">,
): string {
  return row.inquiry_id
    ? `/admin/inquiries?id=${row.inquiry_id}`
    : `/admin/reservations?id=${row.reservation_id}`;
}

export function unreadCount(
  rows: Pick<StaffNotification, "created_at">[],
  seenAt: string | null,
): number {
  if (!seenAt) return rows.length;
  const seen = Date.parse(seenAt);
  return rows.filter((row) => Date.parse(row.created_at) > seen).length;
}
