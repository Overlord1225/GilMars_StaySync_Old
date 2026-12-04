import { describe, expect, it } from "vitest";
import { normalizeReference, referenceError } from "./paymentRef";

describe("payment references", () => {
  it("ignores spaces, dashes and case", () => {
    expect(normalizeReference(" ab-12 cd ")).toBe("AB12CD");
    expect(referenceError("GCash", "1234 567 890123")).toBeNull();
    expect(referenceError("Bank transfer", "ft-26120412345")).toBeNull();
  });

  it("rejects the wrong shape", () => {
    expect(referenceError("GCash", "123456789012")).toMatch("13 digits");
    expect(referenceError("GCash", "12345678901AB")).toMatch("13 digits");
    expect(referenceError("Bank transfer", "ab12")).toMatch("6 to 30");
    expect(referenceError("Bank transfer", "ref#123456")).toMatch("6 to 30");
    expect(referenceError("Bank transfer", "A".repeat(31))).toMatch("6 to 30");
  });
});
