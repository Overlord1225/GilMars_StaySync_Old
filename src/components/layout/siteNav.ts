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

// Visitors can ask a question without an account, and guests with one.
const inquire: NavLinkItem = { label: "Inquire", to: "/inquire" };
const visitorLinks: NavLinkItem[] = [...explore, inquire];

/** The links shown in the desktop bar itself. */
export function primaryLinks(role: UserRole | null): NavLinkItem[] {
  if (role === "guest")
    return [
      ...explore,
      { label: "My reservations", to: "/my-bookings" },
      inquire,
    ];
  return role ? explore : visitorLinks;
}

/** Every link, for the phone menu. */
export function headerLinks(role: UserRole | null): NavLinkItem[] {
  if (role === "guest") return [...visitorLinks, ...accountLinks(role)];
  return role ? [...explore, ...accountLinks(role)] : visitorLinks;
}

export { explore as exploreLinks };
