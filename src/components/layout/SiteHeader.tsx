import { useEffect, useRef } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/useAuth";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import {
  accountLinks,
  exploreLinks,
  headerLinks,
  primaryLinks,
} from "@/components/layout/siteNav";
import { useDismissDetails } from "@/components/layout/useDismissDetails";
import { useSignOut } from "@/components/layout/useSignOut";
import { NextStayLabel } from "@/components/layout/NextStayLabel";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { ChevronDown } from "lucide-react";

const desktopClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors duration-ui ease-ui ${isActive ? "bg-brand-light text-brand-dark" : "text-ink-muted hover:bg-brand-light hover:text-brand-dark"}`;

const menuClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded-control px-3 py-2.5 font-medium transition-colors duration-ui ease-ui ${isActive ? "bg-brand-light text-brand-dark" : "text-ink-muted hover:bg-brand-light hover:text-brand-dark"}`;

const summaryClass =
  "flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full border border-rule-strong px-4 py-2 text-sm font-semibold text-brand-dark transition-colors duration-ui ease-ui hover:border-brand hover:bg-brand-light [&::-webkit-details-marker]:hidden";

const roleLabel = { guest: "Guest", admin: "Admin", super_admin: "Owner" };

const chevron = (
  <ChevronDown
    className="size-3 fill-none stroke-current stroke-[1.5]"
    strokeWidth={1.5}
  />
);

const panelClass =
  "absolute right-0 top-12 z-dropdown min-w-56 rounded-card border border-rule bg-surface p-2 shadow-raised";

export function SiteHeader() {
  const { user, profile, loading } = useAuth();
  const fullName = profile?.full_name?.trim() || user?.email || "Guest";
  const firstName = fullName.split(/\s+/)[0];
  const { pathname } = useLocation();
  const { signingOut, handleSignOut } = useSignOut();
  const mobileRef = useRef<HTMLDetailsElement>(null);
  const accountRef = useRef<HTMLDetailsElement>(null);
  const role = user?.is_active && user.role ? user.role : null;

  useDismissDetails([mobileRef, accountRef]);

  // Close menus after navigating.
  useEffect(() => {
    mobileRef.current?.removeAttribute("open");
    accountRef.current?.removeAttribute("open");
  }, [pathname]);

  const signOutButton = (
    <Button
      variant="outline"
      className="mt-1 w-full"
      loading={signingOut}
      onClick={handleSignOut}
    >
      Sign out
    </Button>
  );

  return (
    <header className="sticky top-0 z-sticky border-b border-rule bg-paper">
      <div className="flex min-h-16 w-full items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-3 px-4 py-2 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label="GilMars StaySync home"
          className="flex min-h-11 items-center gap-2.5 rounded-control"
        >
          <BrandMark className="h-8 w-auto" />
          <span className="flex flex-col leading-none">
            <span className="font-heading text-xl font-medium text-brand-dark">
              GilMars
            </span>
            <span className="mt-1 text-2xs font-semibold uppercase tracking-eyebrow text-ink-muted">
              StaySync
            </span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="hidden md:block">
          <ul className="flex items-center gap-6">
            {(loading && !role ? exploreLinks : primaryLinks(role)).map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end className={desktopClass}>
                  {l.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center justify-end gap-2">
          <ThemeSwitch />
          {loading && !role ? (
            // Holds the account slot while the session is checked, so a
            // signed-in reload does not flash the signed-out buttons.
            <Skeleton
              label="Checking sign-in"
              className="h-11 w-11 rounded-full md:w-28"
            />
          ) : role ? (
            <details ref={accountRef} className="relative">
              <summary className={`${summaryClass} max-md:px-1.5`}>
                <Avatar name={fullName} size="sm" aria-hidden="true" />
                <span className="sr-only">Signed in as {fullName}</span>
                <span
                  aria-hidden="true"
                  className="hidden max-w-32 truncate md:inline"
                >
                  Hi, {firstName}
                </span>
                <span className="hidden md:inline">{chevron}</span>
              </summary>
              <nav
                aria-label="Account navigation"
                className={`${panelClass} max-md:-right-24`}
              >
                <p className="mb-1 border-b border-rule px-3 pb-2 pt-1 text-sm">
                  <span className="block font-semibold text-brand-dark">
                    {fullName}
                  </span>
                  <span className="text-ink-muted">{roleLabel[role]}</span>
                </p>
                <ul className="flex flex-col gap-1">
                  {accountLinks(role).map((l) => (
                    <li key={l.to}>
                      <NavLink to={l.to} end className={menuClass}>
                        {l.label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
                {signOutButton}
              </nav>
            </details>
          ) : (
            <>
              <NavLink
                to="/login"
                className={`${desktopClass} hidden md:inline-flex`}
              >
                Sign in
              </NavLink>
              <span className="hidden sm:block">
                <Link to="/register" className={buttonClass("secondary")}>
                  Create account
                </Link>
              </span>
            </>
          )}
          <details ref={mobileRef} className="relative md:hidden">
            <summary className={summaryClass}>
              Menu
              {chevron}
            </summary>
            <nav aria-label="Mobile navigation" className={panelClass}>
              <ul className="flex flex-col gap-1">
                {[
                  ...headerLinks(role),
                  ...(role
                    ? []
                    : [
                        { label: "Sign in", to: "/login" },
                        { label: "Create account", to: "/register" },
                      ]),
                ].map((l) => (
                  <li key={l.to}>
                    <NavLink to={l.to} end className={menuClass}>
                      {l.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              {role && signOutButton}
            </nav>
          </details>
        </div>
      </div>
      {role === "guest" && user && <NextStayLabel guestId={user.id} />}
    </header>
  );
}
