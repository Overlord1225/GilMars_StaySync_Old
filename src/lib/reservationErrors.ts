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
  if (String(detail.message ?? "").includes("reference first"))
    return "Another guest paid for these dates first. Confirm or reject that request before this one.";
  if (String(detail.message ?? "").includes("not over yet"))
    return "This stay is not over yet, so it cannot be marked completed.";
  if (String(detail.message ?? "").includes("has passed"))
    return "The check-in date has passed. Reject this request instead.";
  if (String(detail.message ?? "").includes("Unit is unavailable"))
    return "This unit is inactive. Activate it before confirming.";
  if (String(detail.message ?? "").includes("Paid date"))
    return "Record the down payment and reference before confirming this StaySync request.";
  return "The reservation could not be updated. Check the details and try again.";
}
