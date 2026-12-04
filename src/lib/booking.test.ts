import { describe, expect, it } from "vitest";
import { bookingCode, bookingStep, nextStay } from "./booking";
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

describe("bookingStep", () => {
  it("follows status and payment", () => {
    expect(bookingStep(row({}))).toBe("requested");
    expect(bookingStep(row({ paid_at: "2026-12-04T00:00:00Z" }))).toBe("paid");
    expect(bookingStep(row({ status: "confirmed" }))).toBe("confirmed");
    expect(bookingStep(row({ status: "completed" }))).toBe("completed");
    expect(bookingStep(row({ status: "cancelled" }))).toBeNull();
    expect(bookingStep(row({ status: "rejected" }))).toBeNull();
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
