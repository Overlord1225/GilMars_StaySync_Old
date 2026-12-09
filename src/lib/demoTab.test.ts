import { describe, expect, it } from "vitest";
import { demoStorageKey } from "./demoTab";

describe("demoStorageKey", () => {
  it("reuses an existing key", () => {
    expect(demoStorageKey("sb-staysync-demo-abc", () => "new")).toBe(
      "sb-staysync-demo-abc",
    );
  });
  it("makes a new key when none exists", () => {
    expect(demoStorageKey(null, () => "xyz")).toBe("sb-staysync-demo-xyz");
  });
});
