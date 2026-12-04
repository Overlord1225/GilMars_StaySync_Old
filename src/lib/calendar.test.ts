import { describe, expect, it } from "vitest";
import { staffDayInfo } from "./calendar";
import type { Reservation } from "./types";

const stay = (
  id: string,
  check_in: string,
  check_out: string,
  extra: Partial<Reservation> = {},
) =>
  ({
    id,
    unit_id: "u1",
    check_in,
    check_out,
    status: "confirmed",
    source: "staysync",
    manual_guest_name: id,
    ...extra,
  }) as Reservation;

describe("staffDayInfo", () => {
  const rows = [
    stay("Ana Cruz", "2026-12-08", "2026-12-10"),
    stay("Ben Reyes", "2026-12-10", "2026-12-11"),
    stay("Repainting", "2026-12-15", "2026-12-16", { source: "block" }),
    stay("Carl Uy", "2026-12-20", "2026-12-21", { status: "pending" }),
    stay("Dina Go", "2026-12-20", "2026-12-21", { status: "pending" }),
    stay("Late Ask", "2026-12-08", "2026-12-09", { status: "pending" }),
    stay("Gone", "2026-12-24", "2026-12-25", { status: "cancelled" }),
    stay("No", "2026-12-25", "2026-12-26", { status: "rejected" }),
    stay("Other", "2026-12-26", "2026-12-27", { unit_id: "u2" }),
  ];
  const info = staffDayInfo(rows, "u1", (row) => row.manual_guest_name ?? "");

  it("names booked nights and frees the check-out day", () => {
    expect(info.get("2026-12-08")).toEqual({
      id: "Ana Cruz",
      kind: "booked",
      short: "Ana",
      full: "Booked by Ana Cruz",
    });
    expect(info.get("2026-12-10")?.full).toBe("Booked by Ben Reyes");
    expect(info.get("2026-12-11")).toBeUndefined();
  });

  it("shows block reasons and pending requests", () => {
    expect(info.get("2026-12-15")).toMatchObject({
      kind: "blocked",
      short: "Blocked",
      full: "Blocked: Repainting",
    });
    expect(info.get("2026-12-20")).toMatchObject({
      kind: "pending",
      short: "Carl +1",
      full: "Pending request from Carl Uy and 1 more",
    });
  });

  it("ignores cancelled, rejected and other rooms", () => {
    for (const day of ["2026-12-24", "2026-12-25", "2026-12-26"])
      expect(info.has(day)).toBe(false);
  });

  it("frees the dates of a completed stay", () => {
    const done = staffDayInfo(
      [stay("done", "2026-12-08", "2026-12-10", { status: "completed" })],
      "u1",
      () => "Ana Cruz",
    );
    expect(done.size).toBe(0);
  });
});
