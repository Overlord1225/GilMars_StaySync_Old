import { describe, expect, it } from "vitest";
import { notificationLink, unreadCount } from "./notifications";

describe("unreadCount", () => {
  const rows = [
    { created_at: "2026-12-05T02:00:00+00:00" },
    { created_at: "2026-12-05T01:00:00+00:00" },
  ];
  it("counts everything before the first mark", () => {
    expect(unreadCount(rows, null)).toBe(2);
  });
  it("counts only rows newer than the mark", () => {
    expect(unreadCount(rows, "2026-12-05T01:30:00+00:00")).toBe(1);
  });
});

describe("notificationLink", () => {
  it("points to the record", () => {
    expect(notificationLink({ reservation_id: "r1", inquiry_id: null })).toBe(
      "/admin/reservations?id=r1",
    );
    expect(notificationLink({ reservation_id: null, inquiry_id: "i1" })).toBe(
      "/admin/inquiries?id=i1",
    );
  });
});
