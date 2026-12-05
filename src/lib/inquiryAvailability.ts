import {
  addDays,
  earliestCheckIn,
  isOverlapping,
  nightsBetween,
  rangeUnavailable,
} from "./dates";
import { formatCurrency, formatStayDate } from "./format";
import { isDayTour, offersDayTour, stayTotal, type StayType } from "./pricing";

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
  stayType: StayType = "overnight",
): { available: boolean; pending: number } {
  const own = rows.filter((row) => row.unit_id === unitId);
  return {
    available: !rangeUnavailable(
      own.filter((row) => row.status === "confirmed"),
      stay.checkIn,
      stay.checkOut,
      stayType,
    ),
    pending: own.filter(
      (row) =>
        row.status === "pending" &&
        isOverlapping(stay.checkIn, stay.checkOut, row.check_in, row.check_out),
    ).length,
  };
}

type Room = Parameters<typeof stayTotal>[0] & {
  id: string;
  name: string;
  capacity: number;
};

type Rules = {
  min_advance_days: number;
  max_advance_days: number;
  max_stay_nights: number;
};

export type RoomResult = {
  id: string;
  name: string;
  available: boolean;
  pending: number;
  total: number;
  /** Confirmed nights inside the asked range. */
  taken: Stay[];
};

export type RequestCheck = Stay & {
  stayType: StayType;
  guests: number;
  nights: number;
  /** The booking rule this request breaks, if any. */
  problem: string | null;
  /** The rooms the guest asked about. */
  rooms: RoomResult[];
  /** Other rooms free for the whole range. */
  others: RoomResult[];
};

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

function ruleProblem(
  { checkIn, checkOut }: Stay,
  guests: number,
  capacity: number,
  rules: Rules,
  today: string,
): string | null {
  if (checkOut <= checkIn) return "check-out must be after check-in";
  if (checkIn < earliestCheckIn(rules.min_advance_days, today))
    return `bookings need at least ${plural(Math.max(1, rules.min_advance_days), "day")} notice`;
  if (checkIn > addDays(today, rules.max_advance_days))
    return `bookings open up to ${rules.max_advance_days} days ahead`;
  if (nightsBetween(checkIn, checkOut) > rules.max_stay_nights)
    return `the longest stay is ${rules.max_stay_nights} nights`;
  if (guests > capacity) return `a room takes up to ${capacity} guests`;
  return null;
}

export function checkRequest({
  stayType = "overnight",
  checkIn,
  checkOut: askedOut,
  guests,
  named,
  rooms,
  rows,
  rules,
  today,
}: Stay & {
  stayType?: StayType;
  guests: number;
  named: Room[];
  rooms: Room[];
  rows: BookingRow[];
  rules: Rules;
  today: string;
}): RequestCheck {
  const dayTour = isDayTour(stayType);
  // A day tour is stored as the one-night range [D, D+1).
  const checkOut = dayTour ? addDays(checkIn, 1) : askedOut;
  const stay = { checkIn, checkOut };
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  const result = (room: Room): RoomResult => ({
    id: room.id,
    name: room.name,
    ...unitAvailability(room.id, stay, rows, stayType),
    total: stayTotal(room, guests, stayType, nights),
    taken: rows
      .filter(
        (row) =>
          row.unit_id === room.id &&
          row.status === "confirmed" &&
          isOverlapping(checkIn, checkOut, row.check_in, row.check_out),
      )
      .map((row) => ({
        checkIn: row.check_in > checkIn ? row.check_in : checkIn,
        checkOut: row.check_out < checkOut ? row.check_out : checkOut,
      }))
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn)),
  });
  const capacity = Math.max(
    0,
    ...(named.length ? named : rooms).map((room) => room.capacity),
  );
  return {
    ...stay,
    stayType,
    guests,
    nights,
    problem:
      ruleProblem(stay, guests, capacity, rules, today) ??
      (dayTour && named.length && !named.some(offersDayTour)
        ? "that room does not offer day tours"
        : null),
    rooms: named.map(result),
    others: rooms
      .filter(
        (room) =>
          room.capacity >= guests &&
          (!dayTour || offersDayTour(room)) &&
          !named.some((item) => item.id === room.id),
      )
      .map(result)
      .filter((room) => room.available),
  };
}

const range = ({ checkIn, checkOut }: Stay) =>
  `${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}`;

const priced = (rooms: RoomResult[]) =>
  rooms
    .map((room) => `${room.name} (${formatCurrency(room.total)})`)
    .join(", ");

function availabilityLines(request: RequestCheck): string[] {
  const dayTour = isDayTour(request.stayType);
  const dates = dayTour
    ? `a day tour on ${formatStayDate(request.checkIn)}`
    : range(request);
  const size = `${dayTour ? "day tour" : plural(request.nights, "night")}, ${plural(request.guests, "guest")}`;
  if (request.problem)
    return [`We cannot book ${dates} because ${request.problem}.`];
  if (!request.rooms.length)
    return request.others.length
      ? [`Free for ${dates} (${size}): ${priced(request.others)}.`]
      : [`Sorry, no room is free for ${dates}.`];
  const lines = request.rooms.map((room) => {
    if (room.available)
      return `${room.name} is available for ${dates} (${size}: ${formatCurrency(room.total)}).`;
    const booked = room.taken.length
      ? ` Already booked: ${room.taken.map(range).join("; ")}.`
      : "";
    return `${room.name} is not available for ${dates}.${booked}`;
  });
  if (request.rooms.some((room) => !room.available))
    lines.push(
      request.others.length
        ? `Free for your dates: ${priced(request.others)}.`
        : "No other room is free for those dates.",
    );
  return lines;
}

export function availabilityReply({
  guestName,
  request,
  downPayment,
  securityDeposit,
}: {
  guestName: string;
  /** Null when no dates are known. */
  request: RequestCheck | null;
  downPayment: string;
  securityDeposit: string;
}): string {
  const bookable =
    !request ||
    (!request.problem &&
      (request.rooms.some((room) => room.available) ||
        request.others.length > 0));
  return [
    `Hello ${guestName}, thank you for your inquiry.`,
    request
      ? availabilityLines(request).join("\n")
      : "Please tell us your preferred dates and room so we can check availability.",
    ...(bookable
      ? [
          `To book:\n- ${downPayment} non-refundable down payment, paid before we confirm\n- ${securityDeposit} refundable security deposit, collected at check-in`,
          "Dates are held only once a booking is confirmed. Thank you!",
        ]
      : ["Thank you!"]),
  ].join("\n\n");
}
