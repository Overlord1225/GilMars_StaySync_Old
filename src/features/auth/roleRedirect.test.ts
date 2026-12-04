import { describe, expect, it } from "vitest";
import { canAccessRole, roleHome, roleRedirect } from "./roleRedirect";

describe("roleHome", () => {
  it("sends guests to their booking dashboard and staff to admin", () => {
    expect(roleHome("guest")).toBe("/my-bookings");
    expect(roleHome("admin")).toBe("/admin");
    expect(roleHome("super_admin")).toBe("/super");
  });
});

describe("roleRedirect", () => {
  it("keeps safe requested destinations", () => {
    expect(roleRedirect("guest", "/my-bookings")).toBe("/my-bookings");
    expect(roleRedirect("admin", "/admin/reservations")).toBe(
      "/admin/reservations",
    );
    expect(roleRedirect("super_admin", "/super/accounts")).toBe(
      "/super/accounts",
    );
  });

  it("does not send guests into staff routes or admins into super admin routes", () => {
    expect(roleRedirect("guest", "/admin")).toBe("/my-bookings");
    expect(roleRedirect("admin", "/super/accounts")).toBe("/admin");
  });

  it("lets the super admin use the admin pages too", () => {
    expect(roleRedirect("super_admin", "/admin/reservations")).toBe(
      "/admin/reservations",
    );
    expect(roleRedirect("super_admin", "/admin/booking-rules")).toBe(
      "/admin/booking-rules",
    );
  });

  it("keeps staff out of guest pages", () => {
    expect(roleRedirect("admin", "/my-bookings")).toBe("/admin");
    expect(roleRedirect("super_admin", "/inquire")).toBe("/super");
    expect(roleRedirect("admin", "/account")).toBe("/admin/account");
    expect(roleRedirect("guest", "/account")).toBe("/account");
    expect(roleRedirect("admin", "/admin/booking-rules")).toBe(
      "/admin/booking-rules",
    );
    expect(roleRedirect("super_admin", "/account")).toBe("/super/account");
  });

  it("matches /admin as a path segment, not a prefix", () => {
    expect(roleRedirect("guest", "/admin/units")).toBe("/my-bookings");
    expect(roleRedirect("guest", "/administrator")).toBe("/administrator");
  });

  it("uses the role home when no destination was requested", () => {
    expect(roleRedirect("guest")).toBe("/my-bookings");
    expect(roleRedirect("admin", "/login")).toBe("/admin");
  });
});

describe("canAccessRole", () => {
  it("handles staff and any-role route groups", () => {
    expect(canAccessRole("admin", ["staff"])).toBe(true);
    expect(canAccessRole("super_admin", ["staff"])).toBe(true);
    expect(canAccessRole("guest", ["staff"])).toBe(false);
    expect(canAccessRole("guest", ["any"])).toBe(true);
  });

  it("keeps guest area routes guest-only", () => {
    expect(canAccessRole("guest", ["guest"])).toBe(true);
    expect(canAccessRole("admin", ["guest"])).toBe(false);
    expect(canAccessRole("super_admin", ["guest"])).toBe(false);
  });

  it("keeps account-area routes available to guests and staff", () => {
    const accountRoles = ["guest", "admin", "super_admin"] as const;
    expect(canAccessRole("guest", [...accountRoles])).toBe(true);
    expect(canAccessRole("admin", [...accountRoles])).toBe(true);
    expect(canAccessRole("super_admin", [...accountRoles])).toBe(true);
  });
});
