import { describe, expect, it } from "vitest";
import {
  completableFrom,
  datesTaken,
  earlierReference,
  requestsBeatenBy,
  sortForStaff,
} from "./reservationOrder";
import type { Reservation } from "./types";

const row = (over: Partial<Reservation>) =>
  ({
    id: "a",
    unit_id: "u",
    status: "confirmed",
    source: "staysync",
    stay_type: "overnight",
    check_in: "2026-12-20",
    check_out: "2026-12-22",
    ...over,
  }) as Reservation;

describe("sortForStaff", () => {
  it("puts upcoming stays first, then the newest of the rest", () => {
    const rows = [
      row({ id: "old", status: "completed", check_in: "2026-11-01" }),
      row({ id: "later", check_in: "2027-01-05", check_out: "2027-01-06" }),
      row({ id: "closed", status: "cancelled", check_in: "2026-12-25" }),
      row({ id: "soon", status: "pending" }),
    ];
    expect(sortForStaff(rows, "2026-12-12").map((r) => r.id)).toEqual([
      "soon",
      "later",
      "closed",
      "old",
    ]);
  });
});

describe("completableFrom", () => {
  it("is check-out for overnight and the visit day for a day tour", () => {
    expect(completableFrom(row({}))).toBe("2026-12-22");
    expect(completableFrom(row({ stay_type: "day_tour" }))).toBe("2026-12-20");
  });
});

describe("earlierReference", () => {
  const first = row({
    id: "first",
    status: "pending",
    reference_submitted_at: "2026-12-12T01:00:00+00:00",
  });
  const second = row({
    id: "second",
    status: "pending",
    reference_submitted_at: "2026-12-12T02:00:00+00:00",
  });

  it("points the second payer to the first, not the other way round", () => {
    const rows = [first, second];
    expect(earlierReference(second, rows, "2026-12-12")?.id).toBe("first");
    expect(earlierReference(first, rows, "2026-12-12")).toBeUndefined();
  });
  it("ignores a rejected or past earlier request", () => {
    const rejected = { ...first, status: "rejected" as const };
    expect(earlierReference(second, [rejected], "2026-12-12")).toBeUndefined();
    expect(earlierReference(second, [first], "2027-01-01")).toBeUndefined();
  });
});

describe("datesTaken", () => {
  const pending = row({ id: "p", status: "pending" });
  it("flags an overlap with a confirmed stay of the same unit", () => {
    expect(datesTaken(pending, [row({})])).toBe(true);
    expect(datesTaken(pending, [row({ unit_id: "other" })])).toBe(false);
  });
  it("allows back-to-back overnight stays", () => {
    const next = row({ check_in: "2026-12-22", check_out: "2026-12-23" });
    expect(datesTaken(pending, [next])).toBe(false);
  });
  it("flags a day tour on a turnover day", () => {
    const tour = row({
      stay_type: "day_tour",
      check_in: "2026-12-22",
      check_out: "2026-12-23",
    });
    expect(datesTaken(pending, [tour])).toBe(true);
  });
});

describe("requestsBeatenBy", () => {
  const request = (over: Partial<Reservation>) =>
    row({ status: "pending", paid_at: null, payment_reference: null, ...over });
  const block = {
    unit_id: "u",
    source: "block" as const,
    stay_type: "overnight",
    check_in: "2026-12-21",
    check_out: "2026-12-23",
  };

  it("counts only unpaid StaySync requests on the same unit and dates", () => {
    const rows = [
      request({ id: "hit" }),
      request({ id: "paid", paid_at: "x" }),
      request({ id: "sent", payment_reference: "123" }),
      request({ id: "other-unit", unit_id: "v" }),
      request({
        id: "back-to-back",
        check_in: "2026-12-23",
        check_out: "2026-12-24",
      }),
      row({ id: "confirmed" }),
    ];
    expect(requestsBeatenBy(block, rows).map((r) => r.id)).toEqual(["hit"]);
  });

  it("applies the day tour turnover rule to bookings but not to blocks", () => {
    const tour = request({
      stay_type: "day_tour",
      check_in: "2026-12-23",
      check_out: "2026-12-24",
    });
    expect(requestsBeatenBy(block, [tour])).toEqual([]);
    expect(
      requestsBeatenBy({ ...block, source: "airbnb" }, [tour]),
    ).toHaveLength(1);
  });
});

describe("earlierReference with taken dates", () => {
  const sent = (over: Partial<Reservation>) =>
    row({
      status: "pending",
      reference_submitted_at: "2026-12-12T02",
      ...over,
    });
  const mine = sent({
    id: "b",
    check_in: "2026-12-19",
    check_out: "2026-12-21",
  });
  const first = sent({ reference_submitted_at: "2026-12-12T01" });
  const airbnb = row({
    id: "c",
    source: "airbnb",
    check_in: "2026-12-21",
    check_out: "2026-12-23",
  });

  it("skips an earlier request that can no longer be confirmed", () => {
    expect(
      earlierReference(mine, [first, mine, airbnb], "2026-12-12"),
    ).toBeUndefined();
  });

  it("still waits for one whose dates are free", () => {
    expect(earlierReference(mine, [first, mine], "2026-12-12")).toBe(first);
  });
});
