import { useEffect, useState } from "react";
import { PaymentReferenceForm } from "@/components/public/PaymentReferenceForm";
import { bookingCode } from "@/lib/booking";
import { getPaymentDetails } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import type { PaymentDetails } from "@/lib/types";

/** Where to send the down payment, then where to type the reference number. */
export function PaymentPanel({
  reservationId,
  amount,
  onSaved,
}: {
  reservationId: string;
  amount: number;
  onSaved?: (method: "GCash" | "Bank transfer", reference: string) => void;
}) {
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    getPaymentDetails()
      .then((data) => {
        if (mounted) setDetails(data);
      })
      .catch(() => {
        if (mounted) setFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const gcash = Boolean(details?.gcash_qr || details?.gcash_number);
  const bank = Boolean(details?.bank_account_number);

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-ink">
        Send {formatCurrency(amount)} and put{" "}
        <strong>{bookingCode(reservationId)}</strong> in the message. Then enter
        the reference number below. GilMars checks the payment and confirms your
        booking.
      </p>
      {!details && !failed && (
        <p role="status" className="text-sm text-ink-muted">
          Loading payment accounts…
        </p>
      )}
      {(failed || (details && !gcash && !bank)) && (
        <p role="alert" className="text-sm text-danger-700">
          The payment accounts are not available right now. Please ask GilMars
          before sending money.
        </p>
      )}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {details && gcash && (
          <section className="rounded-control border border-rule p-3 text-sm">
            <h4 className="font-medium text-brand-dark">GCash</h4>
            {details.gcash_qr && (
              <img
                src={details.gcash_qr}
                alt="GilMars GCash QR code"
                className="mx-auto mt-2 w-full max-w-56"
              />
            )}
            <p className="mt-2 text-ink">{details.gcash_name}</p>
            <p className="tabular-nums text-ink">{details.gcash_number}</p>
          </section>
        )}
        {details && bank && (
          <section className="rounded-control border border-rule p-3 text-sm">
            <h4 className="font-medium text-brand-dark">Bank transfer</h4>
            <p className="mt-2 text-ink">{details.bank_name}</p>
            <p className="text-ink">{details.bank_account_name}</p>
            <p className="tabular-nums text-ink">
              {details.bank_account_number}
            </p>
          </section>
        )}
      </div>
      <PaymentReferenceForm reservationId={reservationId} onSaved={onSaved} />
    </div>
  );
}
