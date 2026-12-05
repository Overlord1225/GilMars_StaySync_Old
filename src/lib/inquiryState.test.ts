import { describe, expect, it } from "vitest";
import { isOpen, needsReply } from "./inquiryState";

describe("inquiry state", () => {
  it("treats new and in progress as open", () => {
    expect(isOpen("new")).toBe(true);
    expect(isOpen("in_progress")).toBe(true);
    expect(isOpen("resolved")).toBe(false);
  });

  it("needs a reply until staff wrote last", () => {
    expect(needsReply("new", [])).toBe(true);
    expect(needsReply("in_progress", [{ from_guest: false }])).toBe(false);
    expect(
      needsReply("in_progress", [{ from_guest: false }, { from_guest: true }]),
    ).toBe(true);
    expect(needsReply("resolved", [{ from_guest: true }])).toBe(false);
  });
});
