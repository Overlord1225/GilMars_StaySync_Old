import { describe, expect, it } from "vitest";
import {
  availabilityReply,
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

  it("quotes the given amounts and the state of each unit", () => {
    const text = availabilityReply({
      guestName: "Ana",
      dates: "Dec 25 to Dec 26",
      units: [{ name: "Unit 122", available: false }],
      downPayment: "₱899",
      securityDeposit: "₱500",
    });
    expect(text).toContain("Hello Ana");
    expect(text).toContain("Unit 122 is not available for Dec 25 to Dec 26");
    expect(text).toContain("₱899 non-refundable down payment");
    expect(text).toContain("₱500 refundable security deposit");
  });
});
