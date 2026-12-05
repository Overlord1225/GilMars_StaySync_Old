import { useState } from "react";
import { DateRangePicker } from "@/components/public/DateRangePicker";
import { StayTypeToggle } from "@/components/public/StayTypeToggle";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/useToast";
import { staffDayInfo } from "@/lib/calendar";
import { addDays, todayManila } from "@/lib/dates";
import { offersDayTour } from "@/lib/pricing";
import { STAY_HOURS } from "@/lib/policies";
import { addAirbnbReservation, addDateBlock } from "@/lib/db";
import { friendlyReservationError } from "@/lib/reservationErrors";
import type { Reservation, Unit } from "@/lib/types";

export type BookingPrefill = {
  guestName: string;
  checkIn: string;
  checkOut: string;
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
      ? { ...emptyForm, guestName: prefill.guestName, notes: prefill.notes }
      : emptyForm,
  );
  const [busy, setBusy] = useState(false);
  const unit = units.find((item) => item.id === unitId);
  const [wantsDayTour, setWantsDayTour] = useState(false);
  const dayTour = wantsDayTour && Boolean(unit && offersDayTour(unit));
  const stayType = dayTour ? "day_tour" : "overnight";

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "block" ? !form.reason.trim() : !form.guestName.trim()) return;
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
    <Card as="section" aria-label="Room calendar">
      <div className="space-y-4">
        <div className="max-w-sm">
          <Select
            id="calendar-unit"
            label="Room calendar"
            value={unitId}
            onChange={(event) => onUnitChange(event.target.value)}
          >
            {units.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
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
          minDate={todayManila()}
          minAdvanceDays={0}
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
            onSubmit={(event) => void save(event)}
            className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-2"
          >
            <div
              role="group"
              aria-label="What to do with these dates"
              className="flex flex-wrap gap-2 sm:col-span-2"
            >
              {(
                [
                  ["block", "Block dates"],
                  ["airbnb", "Add booking"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={mode === value ? "primary" : "outline"}
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                >
                  {label}
                </Button>
              ))}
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
    </Card>
  );
}
