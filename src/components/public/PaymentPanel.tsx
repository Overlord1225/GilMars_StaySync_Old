import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { CopyButton } from "@/components/public/CopyButton";
import { PaymentReferenceForm } from "@/components/public/PaymentReferenceForm";
import { bookingCode } from "@/lib/booking";
import { getPaymentDetails } from "@/lib/db";
import { formatCurrency, formatDeadline } from "@/lib/format";
import type { PaymentDetails } from "@/lib/types";

/** Where to send the down payment, then where to type the reference number. */
export function PaymentPanel({
  reservationId,
  amount,
  payBy,
  onSaved,
}: {
  reservationId: string;
  amount: number;
  /** When an unpaid request expires, if known. */
  payBy?: Date;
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

  const code = bookingCode(reservationId);

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm leading-6 text-ink">
        <p>
          Send <strong>{formatCurrency(amount)}</strong>
          {payBy && (
            <>
              {" "}
              by <strong>{formatDeadline(payBy)}</strong> (Manila time)
            </>
          )}{" "}
          and put your booking code in the payment message. Then enter the
          reference number below.
        </p>
        <p className="flex flex-wrap items-center gap-x-2">
          <span className="text-ink-muted">Booking code</span>
          <strong className="font-heading text-lg tabular-nums text-brand-dark">
            {code}
          </strong>
          <CopyButton value={code} label="booking code" />
        </p>
      </div>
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
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {details && gcash && (
          <section className="rounded-control border border-rule p-4 text-sm">
            <h3 className="font-medium text-brand-dark">GCash</h3>
            {details.gcash_qr && (
              <div className="mt-3 flex flex-col items-start gap-1">
                <img
                  src={details.gcash_qr}
                  alt="GilMars GCash QR code"
                  data-no-dim
                  className="size-56 max-w-full rounded-control border border-rule bg-qr-ground object-contain p-3"
                />
                <a
                  href={details.gcash_qr}
                  download="GilMars-GCash-QR"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand underline"
                >
                  <Download className="size-4" strokeWidth={1.5} />
                  Save QR image
                </a>
              </div>
            )}
            <p className="mt-2 text-ink">{details.gcash_name}</p>
            {details.gcash_number && (
              <p className="flex flex-wrap items-center gap-x-2 tabular-nums text-ink">
                {details.gcash_number}
                <CopyButton value={details.gcash_number} label="GCash number" />
              </p>
            )}
          </section>
        )}
        {details && bank && (
          <section className="rounded-control border border-rule p-4 text-sm">
            <h3 className="font-medium text-brand-dark">Bank transfer</h3>
            <p className="mt-2 text-ink">{details.bank_name}</p>
            <p className="text-ink">{details.bank_account_name}</p>
            {details.bank_account_number && (
              <p className="flex flex-wrap items-center gap-x-2 tabular-nums text-ink">
                {details.bank_account_number}
                <CopyButton
                  value={details.bank_account_number}
                  label="account number"
                />
              </p>
            )}
          </section>
        )}
      </div>
      <p className="text-sm leading-6 text-ink-muted">
        Pay only to the accounts shown here. Cannot pay by GCash or bank
        transfer?{" "}
        <Link className="font-medium text-brand underline" to="/inquire">
          Send us an inquiry
        </Link>
        .
      </p>
      <PaymentReferenceForm reservationId={reservationId} onSaved={onSaved} />
    </div>
  );
}
