import { describe, expect, it, vi } from "vitest";
import { reloadOnStaleChunk } from "./staleChunk";

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("reloadOnStaleChunk", () => {
  it("reloads once, then lets a repeat failure through", () => {
    const store = memory();
    const reload = vi.fn();
    reloadOnStaleChunk(() => store, reload, 1_000_000);
    reloadOnStaleChunk(() => store, reload, 1_005_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again for a later deploy", () => {
    const store = memory();
    const reload = vi.fn();
    reloadOnStaleChunk(() => store, reload, 1_000_000);
    reloadOnStaleChunk(() => store, reload, 2_000_000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload when storage is blocked", () => {
    const reload = vi.fn();
    reloadOnStaleChunk(() => {
      throw new Error("blocked");
    }, reload);
    expect(reload).not.toHaveBeenCalled();
  });
});
