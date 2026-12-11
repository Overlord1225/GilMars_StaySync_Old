import type { UserRole } from "@/lib/types";

export type NavLinkItem = { label: string; to: string };

const explore: NavLinkItem[] = [
  { label: "Our units", to: "/units" },
  { label: "FAQ", to: "/help" },
];

// Links shown for the signed-in role (or signed out when role is null).
export function accountLinks(role: UserRole | null): NavLinkItem[] {
  if (role === "guest") {
    return [
      { label: "My reservations", to: "/my-bookings" },
      { label: "My inquiries", to: "/my-inquiries" },
      { label: "Account", to: "/account" },
    ];
  }
  if (role === "admin") {
    return [
      { label: "Workspace", to: "/admin" },
      { label: "Account", to: "/admin/account" },
    ];
  }
  if (role === "super_admin") {
    return [
      { label: "Dashboard", to: "/super" },
      { label: "Reservations", to: "/admin/reservations" },
      { label: "Account", to: "/super/account" },
    ];
  }
  return [
    { label: "Sign in", to: "/login" },
    { label: "Create account", to: "/register" },
  ];
}

// Visitors can ask a question without an account, so they get Inquire too.
const visitorLinks: NavLinkItem[] = [
  ...explore,
  { label: "Inquire", to: "/inquire" },
];

export function headerLinks(role: UserRole | null): NavLinkItem[] {
  return role ? [...explore, ...accountLinks(role)] : visitorLinks;
}

export { explore as exploreLinks };
