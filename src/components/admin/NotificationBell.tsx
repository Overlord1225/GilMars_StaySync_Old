import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { useDismissDetails } from "@/components/layout/useDismissDetails";
import { formatTimestamp } from "@/lib/format";
import { notificationLink, notificationText } from "@/lib/notifications";
import type { StaffNotification } from "@/lib/types";

export function NotificationBell({
  rows,
  unread,
  onMarkAllRead,
  align = "right",
}: {
  rows: StaffNotification[];
  unread: number;
  onMarkAllRead: () => void;
  /** Edge of the button the panel lines up with. */
  align?: "left" | "right";
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const { pathname, search } = useLocation();
  useDismissDetails([ref]);
  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [pathname, search]);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={`Notifications, ${unread} unread`}
        className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-1.5 rounded-control px-2 text-brand transition-colors duration-ui ease-ui hover:bg-brand-light [&::-webkit-details-marker]:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7Zm4 10a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="rounded-full bg-mango px-1.5 text-xs font-semibold tabular-nums text-on-mango">
            {unread}
          </span>
        )}
      </summary>
      <div
        className={`absolute top-12 z-dropdown w-72 rounded-card border border-rule bg-surface p-2 shadow-raised ${align === "right" ? "right-0" : "left-0"}`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-rule px-2 pb-2">
          <p className="font-medium text-ink">Notifications</p>
          <Button variant="outline" disabled={!unread} onClick={onMarkAllRead}>
            Mark all read
          </Button>
        </div>
        {rows.length === 0 ? (
          <p className="p-2 text-sm text-ink-muted">Nothing yet.</p>
        ) : (
          <ul className="max-h-80 divide-y divide-rule overflow-y-auto">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  to={notificationLink(row)}
                  className="block px-2 py-2 text-sm transition-colors duration-ui ease-ui hover:bg-brand-light"
                >
                  <span className="block font-medium text-brand-dark">
                    {notificationText(row.kind)}
                  </span>
                  <span className="text-ink-muted">
                    {formatTimestamp(row.created_at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
