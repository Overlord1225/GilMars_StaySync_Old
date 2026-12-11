import { describe, expect, it } from "vitest";
import { displayUnitName, formatDeadline } from "./format";

describe("displayUnitName", () => {
  it("turns the spaced hyphen into a no-break en dash", () => {
    expect(displayUnitName("Building F - Unit 122")).toBe(
      "Building F – Unit 122",
    );
  });

  it("leaves names without a separator alone", () => {
    expect(displayUnitName("Sample Unit 3 (demo)")).toBe(
      "Sample Unit 3 (demo)",
    );
    expect(displayUnitName("Twin-bed room")).toBe("Twin-bed room");
  });
});

describe("formatDeadline", () => {
  it("shows the Manila weekday, date and time", () => {
    // 12:30 UTC is 8:30 PM in Manila (UTC+8).
    expect(formatDeadline("2026-12-13T12:30:00Z")).toBe("Sun, Dec 13, 8:30 PM");
  });
});
