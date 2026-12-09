import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/useToast";
import { getPaymentDetails, updatePaymentDetails } from "@/lib/db";
import type { PaymentDetails } from "@/lib/types";

const MAX_QR_BYTES = 300_000;

const fields = [
  ["gcash_name", "GCash account name"],
  ["gcash_number", "GCash number"],
  ["bank_name", "Bank name"],
  ["bank_account_name", "Bank account name"],
  ["bank_account_number", "Bank account number"],
] as const;

export function PaymentDetailsCard() {
  const { showToast } = useToast();
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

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

  function readQr(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_QR_BYTES) {
      showToast("Choose a QR image smaller than 300 KB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () =>
      setDetails(
        (current) => current && { ...current, gcash_qr: String(reader.result) },
      );
    reader.readAsDataURL(file);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!details) return;
    setSaving(true);
    try {
      await updatePaymentDetails(details);
      showToast("Payment accounts saved.", "success");
    } catch {
      showToast(
        "The accounts were not saved. Check the QR image is a PNG, JPG or WebP, then try again.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card as="section" aria-labelledby="payment-accounts-title">
      <h2
        id="payment-accounts-title"
        className="font-heading text-xl text-brand-dark"
      >
        Payment accounts
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Signed-in guests see these when they pay the down payment.
      </p>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-danger-700">
          The payment accounts did not load. Reload the page.
        </p>
      )}
      {!details && !failed && (
        <p role="status" className="mt-3 text-sm text-ink-muted">
          Loading payment accounts…
        </p>
      )}
      {details && (
        <form
          onSubmit={(event) => void save(event)}
          className="mt-4 grid gap-4 sm:grid-cols-2"
        >
          {fields.map(([key, label]) => (
            <Input
              key={key}
              id={key}
              label={label}
              value={details[key]}
              onChange={(event) =>
                setDetails({ ...details, [key]: event.target.value })
              }
            />
          ))}
          <div className="space-y-2">
            <Input
              id="gcash-qr"
              label="GCash QR image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => readQr(event.target.files?.[0])}
            />
            {details.gcash_qr && (
              <>
                <img
                  src={details.gcash_qr}
                  alt="Current GCash QR code"
                  className="size-24 rounded-control border border-rule bg-surface object-contain p-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetails({ ...details, gcash_qr: null })}
                >
                  Remove QR
                </Button>
              </>
            )}
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" loading={saving}>
              Save payment accounts
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
