import { useEffect, useState } from "react";
import { DateRangePicker } from "@/components/public/DateRangePicker";
import { Skeleton } from "@/components/ui/Skeleton";
import { addDays, earliestCheckIn, todayManila } from "@/lib/dates";
import { getBlockedDateRanges, getBookingRules } from "@/lib/db";
import type { BookingRule } from "@/lib/types";

/** The calendar a guest sees for one stay. Booked dates open their details. */
export function GuestViewCalendar({
  unitId,
  onInspect,
}: {
  unitId: string;
  onInspect: (day: string) => void;
}) {
  const [data, setData] = useState<{
    unitId: string;
    rules: BookingRule;
    blocked: { check_in: string; check_out: string }[];
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getBookingRules(), getBlockedDateRanges(unitId)])
      .then(([rules, blocked]) => {
        if (!active) return;
        setData({ unitId, rules, blocked });
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [unitId]);

  if (failed)
    return (
      <p role="alert" className="text-sm text-danger-700">
        We couldn’t load the guest calendar. Reload the page to try again.
      </p>
    );
  if (data?.unitId !== unitId)
    return (
      <Skeleton className="h-96 w-full rounded-card" label="Loading calendar" />
    );

  const minAdvanceDays = Math.max(1, data.rules.min_advance_days ?? 1);
  return (
    <DateRangePicker
      checkIn=""
      checkOut=""
      minDate={earliestCheckIn(minAdvanceDays)}
      minAdvanceDays={minAdvanceDays}
      maxDate={addDays(todayManila(), data.rules.max_advance_days ?? 365)}
      blockedRanges={data.blocked}
      onInspect={onInspect}
    />
  );
}
