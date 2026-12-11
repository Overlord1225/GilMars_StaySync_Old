import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/useAuth";
import { Button } from "@/components/ui/Button";
import { useDismissDetails } from "@/components/layout/useDismissDetails";
import { useSignOut } from "@/components/layout/useSignOut";
import { BrandMark } from "@/components/ui/BrandMark";
import { Modal } from "@/components/ui/Modal";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { NotificationBell } from "@/components/admin/NotificationBell";
import { useStaffNotifications } from "@/hooks/useStaffNotifications";
import { useAdminShortcuts } from "@/hooks/useAdminShortcuts";

type NavLinks = readonly (readonly [string, string])[];

const dailyLinks: NavLinks = [
  ["Reservations", "/admin/reservations"],
  ["Inquiries", "/admin/inquiries"],
  ["Guests", "/admin/guests"],
];

const setupLinks: NavLinks = [["Units", "/admin/units"]];

const adminLinks: NavLinks = [
  ["Dashboard", "/admin"],
  ...dailyLinks,
  ...setupLinks,
];

// `g` then the key goes to the page. Keep in step with the nav above.
const adminShortcuts = {
  d: "/admin",
  r: "/admin/reservations",
  i: "/admin/inquiries",
  g: "/admin/guests",
};
// The owner is also a special admin: owner pages first, then every admin page.
const superShortcuts = {
  d: "/super",
  r: "/admin/reservations",
  i: "/admin/inquiries",
  a: "/super/accounts",
  l: "/super/audit",
};

// Most used first. Accounts covers guests, so the owner has no Guests page.
const superLinks: NavLinks = [
  ["Dashboard", "/super"],
  ...dailyLinks.filter(([, to]) => to !== "/admin/guests"),
  ["Accounts", "/super/accounts"],
  ...setupLinks,
  ["Booking rules", "/super/booking-rules"],
  ["Audit log", "/super/audit"],
];

export function AdminLayout() {
  const { user, profile } = useAuth();
  const fullName = profile?.full_name?.trim() || user?.email || "Staff";
  const { signingOut, handleSignOut } = useSignOut();
  const { pathname } = useLocation();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const notifications = useStaffNotifications();
  useDismissDetails([menuRef]);
  const isSuper = user?.role === "super_admin";
  const home = isSuper ? "/super" : "/admin";
  const pages = isSuper ? superLinks : adminLinks;
  const shortcuts = isSuper ? superShortcuts : adminShortcuts;
  const { helpOpen, setHelpOpen } = useAdminShortcuts(shortcuts);
  // Close the mobile menu after navigating.
  useEffect(() => {
    menuRef.current?.removeAttribute("open");
  }, [pathname]);
  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center rounded-control px-3 py-2 font-medium transition-colors duration-ui ease-ui ${isActive ? "bg-brand-light text-brand-dark" : "text-ink-muted hover:bg-brand-light hover:text-brand"}`;
  const navItems = (
    <div className="flex flex-col gap-0.5">
      {pages.map(([label, to]) => (
        <NavLink key={to} to={to} end={to === home} className={navClass}>
          {label}
        </NavLink>
      ))}
    </div>
  );
  const utilityClass =
    "flex min-h-11 items-center rounded-control px-3 text-sm text-ink-muted transition-colors duration-ui ease-ui hover:bg-brand-light hover:text-brand";
  const utilityLinks = (
    <div className="mt-3 flex flex-col gap-0.5 border-t border-rule pt-3">
      <NavLink to={`${home}/account`} className={utilityClass}>
        My account
      </NavLink>
      <button
        type="button"
        className={`${utilityClass} hidden justify-between lg:flex`}
        onClick={() => setHelpOpen(true)}
      >
        Keyboard shortcuts
        <kbd className="rounded-control border border-rule-strong px-1.5 text-xs">
          ?
        </kbd>
      </button>
      <ThemeSwitch className="mt-1 hidden self-start lg:inline-flex" />
    </div>
  );

  return (
    <div className="min-h-dvh bg-paper">
      <a
        href="#admin-content"
        className="sr-only z-modal rounded-control bg-surface p-3 text-brand focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-sticky flex min-h-16 items-center justify-between border-b border-rule bg-surface px-4 py-2 lg:hidden">
        <Link
          to={home}
          className="flex items-center gap-2 whitespace-nowrap font-heading text-lg font-semibold text-brand-dark"
        >
          <BrandMark className="h-8 w-auto" />
          StaySync
        </Link>
        <div className="flex items-center gap-2">
          <NotificationBell
            rows={notifications.rows}
            unread={notifications.unread}
            onMarkAllRead={() => void notifications.markAllRead()}
          />
          <ThemeSwitch />
          <details ref={menuRef} className="relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center [&::-webkit-details-marker]:hidden rounded-control px-3 py-2 font-medium text-brand">
              Menu
            </summary>
            <nav
              aria-label="Admin menu"
              className="absolute right-0 top-12 z-dropdown flex min-w-56 flex-col gap-1 rounded-card border border-rule bg-surface p-2 shadow-raised"
            >
              <p className="truncate border-b border-rule px-3 pb-2 text-sm font-medium text-ink">
                <span className="sr-only">Signed in as </span>
                {fullName}
              </p>
              {navItems}
              {utilityLinks}
              <Button
                variant="outline"
                className="mt-3"
                loading={signingOut}
                onClick={handleSignOut}
              >
                Sign out
              </Button>
            </nav>
          </details>
        </div>
      </header>
      {/* Full-bleed shell: the sidebar sits at the window edge, the page is capped. */}
      <div className="grid min-h-[calc(100dvh-4rem)] lg:min-h-dvh lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden border-r border-rule bg-surface p-4 lg:block">
          <div className="mb-3 flex items-center justify-between">
            <Link
              to={home}
              className="flex items-center gap-2 px-3 py-2 font-heading text-lg font-semibold text-brand-dark"
            >
              <BrandMark className="h-8 w-auto" />
              StaySync
            </Link>
            <NotificationBell
              rows={notifications.rows}
              unread={notifications.unread}
              onMarkAllRead={() => void notifications.markAllRead()}
            />
          </div>
          <p className="mb-3 truncate border-b border-rule px-3 pb-3 text-sm font-medium text-ink">
            <span className="sr-only">Signed in as </span>
            {fullName}
          </p>
          <nav
            aria-label="Admin navigation"
            className="sticky top-3 flex flex-col gap-0.5"
          >
            {navItems}
            {utilityLinks}
            <Button
              variant="outline"
              className="mt-3"
              loading={signingOut}
              onClick={handleSignOut}
            >
              Sign out
            </Button>
          </nav>
        </aside>
        <main
          id="admin-content"
          className="admin-surface min-w-0 px-4 py-6 sm:px-6 lg:px-8"
        >
          <div key={pathname} className="page-in mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Keyboard shortcuts"
      >
        <p className="text-sm text-ink-muted">
          Press <kbd>g</kbd>, then a key, to jump to a page. Press <kbd>?</kbd>{" "}
          to open or close this list.
        </p>
        <p className="mt-3 text-sm text-ink-muted">
          On Reservations: <kbd>j</kbd> / <kbd>k</kbd> pick a row, <kbd>c</kbd>{" "}
          confirms it, <kbd>p</kbd> jumps to its payment reference.
        </p>
        <dl className="mt-3 grid grid-cols-[3rem_1fr] gap-y-1 text-sm">
          {Object.entries(shortcuts).map(([key, to]) => (
            <div key={key} className="contents">
              <dt>
                <kbd>g</kbd> <kbd>{key}</kbd>
              </dt>
              <dd>{pages.find(([, path]) => path === to)?.[0] ?? to}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </div>
  );
}
