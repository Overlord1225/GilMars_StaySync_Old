import { describe, expect, it } from "vitest";
import {
  manilaDate,
  addDays,
  bookingWindowLabel,
  dateParam,
  earliestCheckIn,
  isOverlapping,
  isValidRange,
  nightsBetween,
  rangeUnavailable,
  selectionMark,
} from "./dates";

describe("reservation date ranges", () => {
  it("allows back-to-back half-open stays", () => {
    expect(
      isOverlapping("2026-11-10", "2026-11-12", "2026-11-12", "2026-11-14"),
    ).toBe(false);
  });

  it("detects same-date and partial overlaps", () => {
    expect(
      isOverlapping("2026-11-10", "2026-11-12", "2026-11-10", "2026-11-12"),
    ).toBe(true);
    expect(
      isOverlapping("2026-11-10", "2026-11-14", "2026-11-12", "2026-11-16"),
    ).toBe(true);
  });

  it("validates departure and computes nights excluding checkout", () => {
    expect(isValidRange("2026-11-10", "2026-11-12")).toBe(true);
    expect(isValidRange("2026-11-10", "2026-11-10")).toBe(false);
    expect(nightsBetween("2026-11-10", "2026-11-12")).toBe(2);
  });
});

describe("earliestCheckIn", () => {
  it("never allows same-day check-in", () => {
    expect(earliestCheckIn(0, "2026-11-04")).toBe("2026-11-05");
    expect(earliestCheckIn(-3, "2026-11-04")).toBe("2026-11-05");
  });

  it("adds the minimum advance days, across month and year ends", () => {
    expect(earliestCheckIn(3, "2026-11-04")).toBe("2026-11-07");
    expect(earliestCheckIn(2, "2026-12-30")).toBe("2027-01-01");
  });
});

describe("month, year and leap-day boundaries", () => {
  it("adds days across a leap day and a year end", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("counts nights across boundaries with check-out excluded", () => {
    expect(nightsBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(nightsBetween("2028-02-28", "2028-03-01")).toBe(2);
  });

  it("treats a stay ending on the 1st as back-to-back with one starting then", () => {
    expect(
      isOverlapping("2026-12-29", "2027-01-01", "2027-01-01", "2027-01-03"),
    ).toBe(false);
  });
});

describe("booking search helpers", () => {
  it("keeps only real dates from the URL", () => {
    expect(dateParam("2026-12-10")).toBe("2026-12-10");
    expect(dateParam("2026-02-31")).toBe("");
    expect(dateParam("2026-13-01")).toBe("");
    expect(dateParam("soon")).toBe("");
    expect(dateParam(null)).toBe("");
  });

  it("describes the booking window", () => {
    expect(bookingWindowLabel(365)).toBe("12 months");
    expect(bookingWindowLabel(180)).toBe("6 months");
    expect(bookingWindowLabel(90)).toBe("3 months");
    expect(bookingWindowLabel(30)).toBe("30 days");
  });
});

describe("rangeUnavailable", () => {
  const row = (
    check_in: string,
    check_out: string,
    stay_type: string,
    source = "staysync",
  ) => ({ check_in, check_out, stay_type, source });
  const booked = [
    row("2026-12-10", "2026-12-12", "overnight"),
    row("2026-12-20", "2026-12-21", "day_tour"),
    row("2026-12-24", "2026-12-26", "overnight", "block"),
  ];
  const taken = (a: string, b: string, type: "overnight" | "day_tour") =>
    rangeUnavailable(booked, a, b, type);

  it("blocks a day tour on another stay's check-out date", () => {
    expect(taken("2026-12-12", "2026-12-13", "day_tour")).toBe(true);
    expect(taken("2026-12-12", "2026-12-13", "overnight")).toBe(false);
  });

  it("blocks an overnight stay ending on a day tour date", () => {
    expect(taken("2026-12-19", "2026-12-20", "overnight")).toBe(true);
    expect(taken("2026-12-21", "2026-12-22", "overnight")).toBe(false);
  });

  it("allows back-to-back day tours", () => {
    expect(taken("2026-12-21", "2026-12-22", "day_tour")).toBe(false);
    expect(taken("2026-12-19", "2026-12-20", "day_tour")).toBe(false);
  });

  it("ignores blocks for the turnover rule but not for overlap", () => {
    expect(taken("2026-12-26", "2026-12-27", "day_tour")).toBe(false);
    expect(taken("2026-12-25", "2026-12-26", "day_tour")).toBe(true);
  });
});

describe("selectionMark", () => {
  it("marks an overnight range with start, nights and end", () => {
    const mark = (day: string) =>
      selectionMark(day, "2026-12-10", "2026-12-13", "overnight");
    expect(mark("2026-12-10")).toBe("start");
    expect(mark("2026-12-12")).toBe("inside");
    expect(mark("2026-12-13")).toBe("end");
    expect(mark("2026-12-14")).toBeNull();
  });

  it("marks only the day tour date", () => {
    const mark = (day: string) =>
      selectionMark(day, "2026-12-10", "2026-12-11", "day_tour");
    expect(mark("2026-12-10")).toBe("start");
    expect(mark("2026-12-11")).toBeNull();
  });
});

describe("manilaDate", () => {
  it("gives the Manila day of a timestamp, not the UTC one", () => {
    expect(manilaDate("2026-12-12T23:00:00+00:00")).toBe("2026-12-13");
    expect(manilaDate("2026-12-12T15:59:59+00:00")).toBe("2026-12-12");
  });
});
