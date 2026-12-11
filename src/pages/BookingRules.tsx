import { PageState } from "@/components/ui/PageState";
import { PaymentDetailsCard } from "@/components/admin/PaymentDetailsCard";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/useToast";
import { getBookingRules, saveBookingRules } from "@/lib/db";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { DEFAULT_DOWN_PAYMENT } from "@/lib/policies";
import { formatCurrency } from "@/lib/format";

export default function BookingRules() {
  const { showToast } = useToast();
  const [advanceDays, setAdvanceDays] = useState("1");
  const [deposit, setDeposit] = useState(String(DEFAULT_DOWN_PAYMENT));
  const [expiryHours, setExpiryHours] = useState("48");
  const [maxNights, setMaxNights] = useState("30");
  const [maxAdvance, setMaxAdvance] = useState("365");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  // The saved down payment: a change to it asks for confirmation first.
  const [savedDeposit, setSavedDeposit] = useState("");
  const [confirmDeposit, setConfirmDeposit] = useState(false);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    dirty,
    "You have unsaved booking rules. Leave this page and discard them?",
  );

  useEffect(() => {
    let mounted = true;
    getBookingRules()
      .then((rules) => {
        if (!mounted) return;
        setAdvanceDays(String(rules.min_advance_days));
        setDeposit(String(rules.deposit_amount));
        setSavedDeposit(String(rules.deposit_amount));
        setExpiryHours(String(rules.pending_expiry_hours));
        setMaxNights(String(rules.max_stay_nights));
        setMaxAdvance(String(rules.max_advance_days));
      })
      .catch(() => {
        if (mounted) setLoadError(true);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [retry]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (Number(deposit) !== Number(savedDeposit)) setConfirmDeposit(true);
    else void save();
  }

  async function save() {
    setConfirmDeposit(false);
    setSaving(true);
    setError("");
    try {
      await saveBookingRules({
        min_advance_days: Math.max(1, Number(advanceDays)),
        deposit_amount: Math.max(0, Number(deposit)),
        pending_expiry_hours: Math.max(1, Math.floor(Number(expiryHours))),
        max_stay_nights: Math.max(1, Math.floor(Number(maxNights))),
        max_advance_days: Math.max(1, Math.floor(Number(maxAdvance))),
      });
      setDirty(false);
      setSavedDeposit(deposit);
      showToast("Booking rules saved.", "success");
    } catch {
      setError("We were unable to save the booking rules. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageState title="Booking rules" />;
  if (loadError)
    return (
      <PageState
        title="Booking rules"
        error={{
          title: "Booking rules did not load",
          description: "Check your connection and try again.",
          onRetry: () => {
            setLoadError(false);
            setLoading(true);
            setRetry((value) => value + 1);
          },
        }}
      />
    );

  return (
    <section className="max-w-2xl space-y-6">
      <PageHeader title="Booking rules" />
      <Card>
        <h2 className="font-heading text-xl text-brand-dark">Booking limits</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Guests see these limits when they request a stay.
        </p>
        <form
          onChange={() => setDirty(true)}
          onSubmit={submit}
          className="mt-5 grid gap-5 sm:grid-cols-2"
        >
          <Input
            id="min-advance"
            label="Minimum advance days"
            type="number"
            min="1"
            step="1"
            required
            value={advanceDays}
            onChange={(event) => setAdvanceDays(event.target.value)}
            hint="Guests cannot request same-day stays."
          />
          <Input
            id="deposit-amount"
            label="Down payment (₱, non-refundable)"
            type="number"
            min="0"
            step="0.01"
            required
            value={deposit}
            hint="Guests see this as the down payment when they request a stay."
            onChange={(event) => setDeposit(event.target.value)}
          />
          <Input
            id="max-stay"
            label="Maximum stay (nights)"
            type="number"
            min="1"
            step="1"
            required
            value={maxNights}
            onChange={(event) => setMaxNights(event.target.value)}
            hint="Guests cannot request a longer stay."
          />
          <Input
            id="max-advance"
            label="Booking window (days ahead)"
            type="number"
            min="1"
            step="1"
            required
            value={maxAdvance}
            onChange={(event) => setMaxAdvance(event.target.value)}
            hint="Guests cannot request a check-in further ahead than this."
          />
          <div className="sm:col-span-2">
            <Input
              id="pending-expiry"
              label="Hours before an unpaid request expires"
              type="number"
              min="1"
              step="1"
              required
              value={expiryHours}
              onChange={(event) => setExpiryHours(event.target.value)}
              hint="Requests with no payment reference are cancelled after this long. Requests with a reference wait for staff."
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger-700 sm:col-span-2">
              {error}
            </p>
          )}
          <div className="sm:col-span-2">
            <Button type="submit" loading={saving} disabled={!dirty}>
              Save rules
            </Button>
          </div>
        </form>
      </Card>
      {unsavedDialog}
      <ConfirmDialog
        open={confirmDeposit}
        onClose={() => setConfirmDeposit(false)}
        onConfirm={() => void save()}
        loading={saving}
        tone="primary"
        title="Change the down payment?"
        consequence={`New requests will ask for ${formatCurrency(Number(deposit))} instead of ${formatCurrency(Number(savedDeposit))}. Requests already sent keep their amount.`}
        confirmLabel="Change down payment"
        cancelLabel="Keep current amount"
      />
      <PaymentDetailsCard />
    </section>
  );
}
