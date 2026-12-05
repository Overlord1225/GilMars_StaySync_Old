import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { formatCurrency } from "@/lib/format";
import { DEFAULT_DOWN_PAYMENT } from "@/lib/policies";
import type { Reservation } from "@/lib/types";

export type PaymentDetails = {
  method: "GCash" | "Bank transfer";
  reference: string;
  amount: number;
};

/**
 * One step from a pending request to a confirmed booking. When the down payment
 * is not recorded yet, staff check the reference here first.
 */
export function VerifyConfirmDialog({
  target,
  onClose,
  onConfirm,
}: {
  target: Reservation | null;
  onClose: () => void;
  /** `payment` is null when nothing needs recording. */
  onConfirm: (row: Reservation, payment: PaymentDetails | null) => void;
}) {
  const [edit, setEdit] = useState<Partial<PaymentDetails>>({});
  const unpaid = Boolean(
    target && target.source === "staysync" && !target.paid_at,
  );
  const method =
    edit.method ??
    (target?.payment_method === "Bank transfer" ? "Bank transfer" : "GCash");
  const reference = edit.reference ?? target?.payment_reference ?? "";
  const amount = target?.deposit_amount ?? DEFAULT_DOWN_PAYMENT;
  const close = () => {
    setEdit({});
    onClose();
  };

  return (
    <ConfirmDialog
      open={Boolean(target)}
      onClose={close}
      onConfirm={() => {
        if (!target) return;
        const payment = unpaid
          ? { method, reference: reference.trim(), amount }
          : null;
        close();
        onConfirm(target, payment);
      }}
      tone="primary"
      confirmDisabled={unpaid && !reference.trim()}
      title={unpaid ? "Verify payment and confirm?" : "Confirm this booking?"}
      consequence={
        unpaid
          ? `Check that ${formatCurrency(amount)} arrived in your account first. This records the down payment, blocks the dates and emails the guest.`
          : "The dates are blocked for this stay. StaySync guests also get the confirmation email."
      }
      confirmLabel={unpaid ? "Payment received, confirm" : "Confirm booking"}
    >
      {unpaid && (
        <div className="space-y-3">
          <Select
            id="verify-method"
            label="Payment method"
            value={method}
            onChange={(event) =>
              setEdit({
                ...edit,
                method: event.target.value as PaymentDetails["method"],
              })
            }
          >
            <option>GCash</option>
            <option>Bank transfer</option>
          </Select>
          <Input
            id="verify-reference"
            label="Payment reference"
            hint={
              target?.payment_reference
                ? "Sent by the guest."
                : "The guest has not sent one yet."
            }
            value={reference}
            onChange={(event) =>
              setEdit({ ...edit, reference: event.target.value })
            }
          />
        </div>
      )}
    </ConfirmDialog>
  );
}
