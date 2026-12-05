export function friendlyReservationError(error: unknown): string {
  const detail =
    typeof error === "object" && error !== null
      ? (error as { code?: unknown; message?: unknown })
      : {};
  if (
    detail.code === "23P01" ||
    String(detail.message ?? "").includes("overlap")
  )
    return "These dates were just taken by another confirmed booking.";
  if (String(detail.message ?? "").includes("in the past"))
    return "The new check-in cannot be in the past.";
  if (String(detail.message ?? "").includes("Paid date"))
    return "Record the down payment and reference before confirming this StaySync request.";
  return "The reservation could not be updated. Check the details and try again.";
}
