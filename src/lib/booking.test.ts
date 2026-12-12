import { describe, expect, it } from "vitest";
import { bookingCode, bookingNote, nextStay } from "./booking";
import type { Reservation } from "./types";

const row = (extra: Partial<Reservation>) =>
  ({
    id: "ab12cd34-0000-0000-0000-000000000000",
    status: "pending",
    paid_at: null,
    check_in: "2026-12-10",
    check_out: "2026-12-12",
    ...extra,
  }) as Reservation;

describe("bookingCode", () => {
  it("is GM- plus the first 8 characters", () => {
    expect(bookingCode(row({}).id)).toBe("GM-AB12CD34");
  });
});

describe("bookingNote", () => {
  it("says one thing: what happens next", () => {
    expect(bookingNote(row({}), "Dec 6, 6:00 PM")).toBe(
      "Pay the down payment and send your reference number by Dec 6, 6:00 PM (Manila time), or the request expires.",
    );
    expect(bookingNote(row({}), null)).toBe(
      "Pay the down payment to confirm your booking.",
    );
    expect(bookingNote(row({ payment_reference: "123" }), null)).toBe(
      "GilMars is checking your payment (reference 123).",
    );
    expect(bookingNote(row({ paid_at: "x" }), null)).toBe(
      "Payment verified. GilMars will confirm your booking.",
    );
    expect(bookingNote(row({ status: "confirmed" }), null)).toBe(
      "Check-in instructions will be shared by our staff.",
    );
    expect(
      bookingNote(
        row({ status: "rejected", rejection_reason: "Unit repair" }),
        null,
      ),
    ).toBe("Not approved: Unit repair");
    expect(bookingNote(row({ status: "cancelled" }), null)).toBeNull();
    expect(bookingNote(row({ status: "completed" }), null)).toBeNull();
  });
});

describe("bookingNote after the check-in date", () => {
  const passed =
    "The check-in date has passed, so do not send a payment. If you already paid, contact GilMars.";

  it("stops asking an unverified request for money", () => {
    expect(bookingNote(row({}), "Dec 6, 6:00 PM", "2026-12-11")).toBe(passed);
    expect(
      bookingNote(row({ payment_reference: "123" }), null, "2026-12-11"),
    ).toBe(passed);
  });

  it("still asks on the check-in date itself", () => {
    expect(bookingNote(row({}), null, "2026-12-10")).toBe(
      "Pay the down payment to confirm your booking.",
    );
  });
});

describe("nextStay", () => {
  it("picks the soonest open stay, confirmed before pending", () => {
    const rows = [
      row({ id: "past", status: "confirmed", check_out: "2026-12-01" }),
      row({ id: "pending", check_in: "2026-12-05", check_out: "2026-12-06" }),
      row({ id: "later", status: "confirmed", check_in: "2026-12-20" }),
      row({ id: "soon", status: "confirmed", check_in: "2026-12-10" }),
    ];
    expect(nextStay(rows, "2026-12-04")?.id).toBe("soon");
    expect(nextStay(rows.slice(0, 2), "2026-12-04")?.id).toBe("pending");
    expect(nextStay([], "2026-12-04")).toBeUndefined();
  });
});
