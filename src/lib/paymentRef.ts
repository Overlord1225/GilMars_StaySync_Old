export type PaymentMethod = "GCash" | "Bank transfer";

/** Mirrors submit_deposit_reference: no spaces or dashes, upper case. */
export function normalizeReference(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

export const referenceHint: Record<PaymentMethod, string> = {
  GCash: "The 13-digit reference number on your GCash receipt.",
  "Bank transfer": "The 6 to 30 letters or numbers on your transfer slip.",
};

const FORMAT: Record<PaymentMethod, RegExp> = {
  GCash: /^[0-9]{13}$/,
  "Bank transfer": /^[A-Z0-9]{6,30}$/,
};

/** An error message for the guest, or null when the reference is usable. */
export function referenceError(
  method: PaymentMethod,
  value: string,
): string | null {
  if (FORMAT[method].test(normalizeReference(value))) return null;
  return method === "GCash"
    ? "A GCash reference number has 13 digits."
    : "A bank reference has 6 to 30 letters or numbers.";
}
