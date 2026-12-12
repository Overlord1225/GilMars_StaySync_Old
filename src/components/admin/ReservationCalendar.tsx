import { displayUnitName } from "@/lib/format";
import { useEffect, useState } from "react";
import { DateRangePicker } from "@/components/public/DateRangePicker";
import { StayTypeToggle } from "@/components/public/StayTypeToggle";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import { staffDayInfo } from "@/lib/calendar";
import { addDays, earliestCheckIn } from "@/lib/dates";
import { offersDayTour } from "@/lib/pricing";
import { STAY_HOURS } from "@/lib/policies";
import { addAirbnbReservation, addDateBlock, getBookingRules } from "@/lib/db";
import { friendlyReservationError } from "@/lib/reservationErrors";
import { requestsBeatenBy } from "@/lib/reservationOrder";
import type { Reservation, Unit } from "@/lib/types";

export type BookingPrefill = {
  guestName: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  stayType: "overnight" | "day_tour";
  notes: string;
};

type Props = {
  units: Unit[];
  rows: Reservation[];
  unitId: string;
  initialCheckIn: string;
  /** Details carried over from an inquiry; opens the "Add booking" form. */
  prefill?: BookingPrefill;
  onUnitChange: (unitId: string) => void;
  nameOf: (row: Reservation) => string;
  onInspect: (reservationId: string) => void;
  onCreated: (id: string, message: string) => void;
};

const emptyForm = { reason: "", guestName: "", guests: "1", notes: "" };

export function ReservationCalendar({
  units,
  rows,
  unitId,
  initialCheckIn,
  prefill,
  onUnitChange,
  nameOf,
  onInspect,
  onCreated,
}: Props) {
  const { showToast } = useToast();
  // The page keys this component by room, so a room change resets the pick.
  const [{ checkIn, checkOut }, setPick] = useState({
    checkIn: prefill?.checkIn || initialCheckIn,
    checkOut: prefill?.checkOut ?? "",
  });
  const [mode, setMode] = useState<"block" | "airbnb">(
    prefill ? "airbnb" : "block",
  );
  const [form, setForm] = useState(() =>
    prefill
      ? {
          ...emptyForm,
          guestName: prefill.guestName,
          guests: prefill.guests,
          notes: prefill.notes,
        }
      : emptyForm,
  );
  const [busy, setBusy] = useState(false);
  // Staff follow the same advance rule as guests: no same-day dates.
  const [minAdvanceDays, setMinAdvanceDays] = useState(1);
  useEffect(() => {
    void getBookingRules()
      .then((rules) => {
        if (rules) setMinAdvanceDays(rules.min_advance_days);
      })
      .catch(() => undefined);
  }, []);
  const unit = units.find((item) => item.id === unitId);
  const [wantsDayTour, setWantsDayTour] = useState(
    prefill?.stayType === "day_tour",
  );
  const dayTour = wantsDayTour && Boolean(unit && offersDayTour(unit));
  const stayType = dayTour ? "day_tour" : "overnight";
  // How many unpaid requests staff are asked to approve rejecting.
  const [rejecting, setRejecting] = useState(0);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "block" ? !form.reason.trim() : !form.guestName.trim()) return;
    const beaten = requestsBeatenBy(
      {
        unit_id: unitId,
        source: mode,
        stay_type: mode === "block" ? "overnight" : stayType,
        check_in: checkIn,
        check_out: checkOut,
      },
      rows,
    ).length;
    if (beaten) setRejecting(beaten);
    else void save();
  }

  async function save() {
    setRejecting(0);
    setBusy(true);
    try {
      const id =
        mode === "block"
          ? await addDateBlock({
              unitId,
              reason: form.reason.trim(),
              start: checkIn,
              end: checkOut,
            })
          : await addAirbnbReservation({
              unitId,
              guestName: form.guestName.trim(),
              checkIn,
              checkOut,
              guests: Number(form.guests),
              notes: form.notes.trim() || null,
              stayType,
            });
      setForm(emptyForm);
      setPick({ checkIn: "", checkOut: "" });
      onCreated(
        id,
        mode === "block"
          ? "Dates blocked."
          : dayTour
            ? "Day tour added."
            : "Booking added.",
      );
    } catch (cause) {
      showToast(friendlyReservationError(cause), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="section" aria-label="Unit calendar">
      <div className="space-y-4">
        <div className="max-w-sm">
          <Select
            id="calendar-unit"
            label="Unit calendar"
            value={unitId}
            onChange={(event) => onUnitChange(event.target.value)}
          >
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                {displayUnitName(item.name)}
              </option>
            ))}
          </Select>
        </div>
        {unit && offersDayTour(unit) ? (
          <StayTypeToggle
            dayTour={dayTour}
            onChange={(next) => {
              setWantsDayTour(next);
              // A day tour is one date, stored as [D, D+1).
              setPick((pick) =>
                next && pick.checkIn
                  ? { ...pick, checkOut: addDays(pick.checkIn, 1) }
                  : pick,
              );
            }}
          />
        ) : (
          <p className="text-sm text-ink-muted">{STAY_HOURS.overnight}.</p>
        )}
        <DateRangePicker
          checkIn={checkIn}
          checkOut={checkOut}
          minDate={earliestCheckIn(minAdvanceDays)}
          maxNights={dayTour ? 1 : undefined}
          stayType={stayType}
          blockedRanges={rows.filter(
            (row) => row.unit_id === unitId && row.status === "confirmed",
          )}
          dayInfo={staffDayInfo(rows, unitId, nameOf)}
          onInspect={onInspect}
          onChange={(start, end) =>
            setPick({
              checkIn: start,
              checkOut: dayTour && start ? addDays(start, 1) : end,
            })
          }
        />
        {checkIn && checkOut && (
          <form
            onSubmit={submit}
            className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <SegmentedControl
                label="What to do with these dates"
                hideLabel
                options={[
                  ["block", "Block dates"],
                  ["airbnb", "Add booking"],
                ]}
                value={mode}
                onChange={setMode}
              />
            </div>
            {mode === "block" ? (
              <Input
                id="block-reason"
                label="Reason (maintenance, owner stay)"
                required
                value={form.reason}
                onChange={(event) =>
                  setForm({ ...form, reason: event.target.value })
                }
              />
            ) : (
              <>
                <Input
                  id="manual-name"
                  label="Guest name"
                  required
                  value={form.guestName}
                  onChange={(event) =>
                    setForm({ ...form, guestName: event.target.value })
                  }
                />
                <Input
                  id="manual-guests"
                  label="Guests"
                  type="number"
                  min="1"
                  max={unit?.capacity}
                  required
                  value={form.guests}
                  onChange={(event) =>
                    setForm({ ...form, guests: event.target.value })
                  }
                />
                <Textarea
                  id="manual-notes"
                  label="Notes"
                  value={form.notes}
                  onChange={(event) =>
                    setForm({ ...form, notes: event.target.value })
                  }
                />
              </>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" loading={busy}>
                {mode === "block" ? "Save block" : "Save booking"}
              </Button>
            </div>
          </form>
        )}
      </div>
      <ConfirmDialog
        open={rejecting > 0}
        onClose={() => setRejecting(0)}
        onConfirm={() => void save()}
        title="Reject unpaid requests?"
        consequence={`Saving this rejects ${rejecting} unpaid ${rejecting === 1 ? "request" : "requests"} for these dates. Undo does not bring ${rejecting === 1 ? "it" : "them"} back.`}
        confirmLabel="Save and reject"
        cancelLabel="Go back"
      />
    </Card>
  );
}
