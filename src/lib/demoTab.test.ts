import { describe, expect, it } from "vitest";
import { demoStorageKey, isDemoRequest } from "./demoTab";

describe("isDemoRequest", () => {
  it("detects the demo flag", () => {
    expect(isDemoRequest("?demo")).toBe(true);
    expect(isDemoRequest("?demo=1")).toBe(true);
    expect(isDemoRequest("?x=1&demo")).toBe(true);
  });
  it("is false without the flag", () => {
    expect(isDemoRequest("")).toBe(false);
    expect(isDemoRequest("?x=1")).toBe(false);
    expect(isDemoRequest("?demonstration=1")).toBe(false);
  });
});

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
