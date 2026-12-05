import type { UserRole } from "@/lib/types";

export type NavLinkItem = { label: string; to: string };

const explore: NavLinkItem[] = [
  { label: "Our rooms", to: "/units" },
  { label: "FAQ", to: "/help" },
];

const inquire: NavLinkItem = { label: "Inquire now", to: "/inquire" };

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
      { label: "Owner dashboard", to: "/super" },
      { label: "Workspace", to: "/admin/reservations" },
      { label: "Account", to: "/super/account" },
    ];
  }
  return [
    { label: "Sign in", to: "/login" },
    { label: "Create account", to: "/register" },
  ];
}

export function headerLinks(role: UserRole | null): NavLinkItem[] {
  // Signed-out visitors can inquire without an account.
  if (role) return [...explore, ...accountLinks(role)];
  const [rooms, faq] = explore as [NavLinkItem, NavLinkItem];
  return [rooms, inquire, faq];
}

export { explore as exploreLinks };
