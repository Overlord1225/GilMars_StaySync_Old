import { addDays, isOverlapping, rangeUnavailable } from "./dates";

export type Stay = { checkIn: string; checkOut: string };

type BookingRow = {
  unit_id: string;
  status: string;
  source: string;
  stay_type: string;
  check_in: string;
  check_out: string;
};

/** The dates the guest asked about, as a half-open range. */
export function inquiryStay(inquiry: {
  preferred_check_in: string | null;
  preferred_check_out: string | null;
}): Stay | null {
  const checkIn = inquiry.preferred_check_in;
  if (!checkIn) return null;
  const out = inquiry.preferred_check_out;
  return {
    checkIn,
    checkOut: out && out > checkIn ? out : addDays(checkIn, 1),
  };
}

/** The unit the guest picked, else any unit number written in the message. */
export function inquiryUnits<U extends { id: string; name: string }>(
  inquiry: {
    unit_id: string | null;
    subject: string | null;
    message: string;
  },
  units: U[],
): U[] {
  if (inquiry.unit_id)
    return units.filter((unit) => unit.id === inquiry.unit_id);
  const text = `${inquiry.subject ?? ""} ${inquiry.message}`;
  return units.filter((unit) => {
    const number = unit.name.match(/\d{3,}/)?.[0];
    return Boolean(number && new RegExp(`\\b${number}\\b`).test(text));
  });
}

/** Only confirmed rows block dates; pending requests are counted for staff. */
export function unitAvailability(
  unitId: string,
  stay: Stay,
  rows: BookingRow[],
): { available: boolean; pending: number } {
  const own = rows.filter((row) => row.unit_id === unitId);
  return {
    available: !rangeUnavailable(
      own.filter((row) => row.status === "confirmed"),
      stay.checkIn,
      stay.checkOut,
    ),
    pending: own.filter(
      (row) =>
        row.status === "pending" &&
        isOverlapping(stay.checkIn, stay.checkOut, row.check_in, row.check_out),
    ).length,
  };
}

export function availabilityReply({
  guestName,
  dates,
  units,
  downPayment,
  securityDeposit,
}: {
  guestName: string;
  dates: string | null;
  units: { name: string; available: boolean }[];
  downPayment: string;
  securityDeposit: string;
}): string {
  const availability = !dates
    ? "Please tell us your preferred dates and room so we can check availability."
    : units.length
      ? units
          .map(
            (unit) =>
              `${unit.name} is ${unit.available ? "available" : "not available"} for ${dates}.`,
          )
          .join("\n")
      : `Please tell us which room you would like for ${dates}.`;
  return [
    `Hello ${guestName}, thank you for your inquiry.`,
    availability,
    `To book:\n- ${downPayment} non-refundable down payment, paid before we confirm\n- ${securityDeposit} refundable security deposit, collected at check-in`,
    "Dates are held only once a booking is confirmed. Thank you!",
  ].join("\n\n");
}
