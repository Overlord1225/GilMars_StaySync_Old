import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { startCheckout } from "@/lib/db";
import { formatCurrency } from "@/lib/format";

export function PayNowButton({
  reservationId,
  amount,
}: {
  reservationId: string;
  amount: number;
}) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  async function pay() {
    setOpening(true);
    setError("");
    try {
      window.location.assign(await startCheckout(reservationId));
    } catch {
      setError(
        "The payment page could not be opened. Please try again, or ask GilMars.",
      );
      setOpening(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" loading={opening} onClick={() => void pay()}>
        Pay {formatCurrency(amount)} now
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
