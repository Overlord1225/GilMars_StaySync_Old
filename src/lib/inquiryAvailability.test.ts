import { describe, expect, it } from "vitest";
import {
  availabilityReply,
  checkRequest,
  inquiryStay,
  inquiryUnits,
  unitAvailability,
} from "./inquiryAvailability";

const units = [
  { id: "f", name: "Building F - Unit 122" },
  { id: "g", name: "Building G - Unit 530" },
  { id: "s", name: "Sample Unit 3 (demo)" },
];
const base = { unit_id: null, subject: null, message: "Hello" };
const confirmed = {
  unit_id: "f",
  status: "confirmed",
  source: "staysync",
  stay_type: "overnight",
  check_in: "2026-12-25",
  check_out: "2026-12-27",
};

describe("inquiry availability", () => {
  it("reads preferred dates, one night when no check-out is given", () => {
    expect(
      inquiryStay({
        preferred_check_in: "2026-12-25",
        preferred_check_out: null,
      }),
    ).toEqual({ checkIn: "2026-12-25", checkOut: "2026-12-26" });
    expect(
      inquiryStay({ preferred_check_in: null, preferred_check_out: null }),
    ).toBeNull();
  });

  it("takes the chosen unit first, then unit numbers in the text", () => {
    expect(inquiryUnits({ ...base, unit_id: "g" }, units)).toEqual([units[1]]);
    expect(
      inquiryUnits({ ...base, message: "Is unit 122 free?" }, units),
    ).toEqual([units[0]]);
    expect(
      inquiryUnits({ ...base, message: "My budget is 1220" }, units),
    ).toEqual([]);
  });

  it("only confirmed stays block, and check-out day is free", () => {
    const stay = { checkIn: "2026-12-26", checkOut: "2026-12-27" };
    expect(unitAvailability("f", stay, [confirmed]).available).toBe(false);
    expect(
      unitAvailability("f", stay, [{ ...confirmed, status: "pending" }]),
    ).toEqual({ available: true, pending: 1 });
    expect(
      unitAvailability("f", { checkIn: "2026-12-27", checkOut: "2026-12-28" }, [
        confirmed,
      ]).available,
    ).toBe(true);
  });
});

const room = (id: string, name: string, extra = {}) => ({
  id,
  name,
  capacity: 4,
  price_per_night: 1899,
  price_3_guests: 2399,
  price_4_guests: 2899,
  extra_guest_fee: 500,
  day_tour_price: null,
  day_tour_price_3_guests: null,
  day_tour_price_4_guests: null,
  day_tour_extra_guest_fee: null,
  ...extra,
});
const f = room("f", "Unit 122");
const g = room("g", "Unit 530");
const rules = {
  min_advance_days: 1,
  max_advance_days: 365,
  max_stay_nights: 30,
};
const ask = (extra = {}) =>
  checkRequest({
    checkIn: "2026-12-25",
    checkOut: "2027-01-01",
    guests: 2,
    named: [f],
    rooms: [f, g],
    rows: [],
    rules,
    today: "2026-12-05",
    ...extra,
  });
const reply = (request: ReturnType<typeof ask> | null) =>
  availabilityReply({
    guestName: "Ana",
    request,
    downPayment: "₱899",
    securityDeposit: "₱500",
  });

describe("checkRequest and reply", () => {
  it("prices a free week", () => {
    const request = ask();
    expect(request.nights).toBe(7);
    expect(request.rooms[0]).toMatchObject({ available: true, total: 13293 });
    expect(reply(request)).toContain("Unit 122 is available");
    expect(reply(request)).toContain("7 nights, 2 guests: ₱13,293");
    expect(reply(request)).toContain("₱899 non-refundable down payment");
    expect(reply(request)).toContain("₱500 refundable security deposit");
  });

  it("names the booked nights and offers the free room", () => {
    const request = ask({
      rows: [{ ...confirmed, check_in: "2026-12-23", check_out: "2026-12-27" }],
    });
    expect(request.rooms[0]?.taken).toEqual([
      { checkIn: "2026-12-25", checkOut: "2026-12-27" },
    ]);
    expect(request.others.map((other) => other.name)).toEqual(["Unit 530"]);
    expect(reply(request)).toContain("Unit 122 is not available");
    expect(reply(request)).toContain("Already booked");
    expect(reply(request)).toContain("Unit 530");
  });

  it("lists free rooms when none is named, and says when none is", () => {
    expect(reply(ask({ named: [] }))).toContain("Unit 122 (₱13,293)");
    const full = ask({
      named: [],
      rows: ["f", "g"].map((unit_id) => ({ ...confirmed, unit_id })),
    });
    expect(reply(full)).toContain("no room is free");
    expect(reply(full)).not.toContain("down payment");
  });

  it("states the booking rule that blocks a request", () => {
    expect(ask({ checkIn: "2026-12-05" }).problem).toContain("notice");
    expect(ask({ checkOut: "2026-12-25" }).problem).toContain("after check-in");
    expect(ask({ checkOut: "2027-02-01" }).problem).toContain("30 nights");
    expect(ask({ guests: 6 }).problem).toContain("4 guests");
    expect(
      ask({ checkIn: "2028-01-01", checkOut: "2028-01-02" }).problem,
    ).toContain("365 days");
    expect(reply(ask({ guests: 6 }))).toContain("4 guests");
  });

  it("asks for dates when there are none", () => {
    expect(reply(null)).toContain("preferred dates");
  });

  it("checks and prices a day tour as one day", () => {
    const tour = { ...f, day_tour_price: 1599 };
    const request = ask({
      stayType: "day_tour",
      checkOut: "",
      named: [tour],
      rooms: [tour, g],
      rows: [{ ...confirmed, check_in: "2026-12-23", check_out: "2026-12-25" }],
    });
    // The overnight guest leaves that morning, so the day tour is blocked.
    expect(request.checkOut).toBe("2026-12-26");
    expect(request.rooms[0]).toMatchObject({ available: false, total: 1599 });
    // Unit 530 has no day-tour price, so it is not offered instead.
    expect(request.others).toEqual([]);
    expect(reply(request)).toContain("for a day tour on");
  });
});
