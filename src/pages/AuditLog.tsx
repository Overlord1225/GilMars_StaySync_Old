import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Head } from "@/components/ui/Head";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { AUDIT_PAGE_SIZE, getAuditLog, type AuditFilters } from "@/lib/db";
import type { AuditLogEntry } from "@/lib/types";
import type { Json } from "@/lib/database.types";
import { formatStayDate } from "@/lib/format";

const whenFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  dateStyle: "medium",
  timeStyle: "short",
});

const ACTION_LABELS: Record<string, string> = {
  "staff.create": "Created admin account",
  "staff.reset_password": "Sent password reset",
  "staff.update_password": "Updated admin password",
  "staff.role": "Changed role",
  "staff.is_active": "Changed active status",
  "reservation.added": "Added a booking or block",
  "reservation.confirmed": "Confirmed a reservation",
  "reservation.rejected": "Rejected a reservation",
  "reservation.cancelled": "Cancelled a reservation",
  "reservation.completed": "Marked a reservation completed",
  "reservation.deposit": "Recorded a down payment",
  "reservation.rescheduled": "Rescheduled a reservation",
  "inquiry.status": "Changed inquiry status",
  "inquiry.category": "Changed inquiry category",
  inquiry_deleted: "Deleted an inquiry",
  review_hidden: "Hid a review",
  "staff.email": "Changed account email",
  "staff.full_name": "Changed account name",
};

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Owner",
  admin: "Admin",
};

function actionLabel(action: string) {
  return (
    ACTION_LABELS[action] ??
    (action.startsWith("staff.")
      ? "Edited account details"
      : action.replaceAll(".", " · ").replaceAll("_", " "))
  );
}

const TARGET_LABELS: Record<string, string> = {
  reservations: "Reservation",
  inquiries: "Inquiry",
  profiles: "Account",
  reviews: "Review",
};

const DETAIL_LABELS: Record<string, string> = {
  status: "Status",
  category: "Category",
  email: "Email",
  full_name: "Name",
  role: "Role",
  is_active: "Active",
};

function detailValue(key: string, value: Json): string {
  if (value === null || typeof value === "object") return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  const text = String(value);
  if (key === "role") return ROLE_LABELS[text] ?? text;
  return text.replaceAll("_", " ");
}

/** Short, readable lines from the logged workflow fields. */
function auditDetails(details: Json | null, table: string | null): string[] {
  if (!details || typeof details !== "object" || Array.isArray(details))
    return [];
  const lines: string[] = [];
  const checkIn = details.check_in;
  const checkOut = details.check_out;
  if (typeof checkIn === "string")
    lines.push(
      typeof checkOut === "string"
        ? `${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}`
        : formatStayDate(checkIn),
    );
  const previous = details.previous;
  const updates = details.updates;
  if (
    updates &&
    typeof updates === "object" &&
    !Array.isArray(updates) &&
    previous &&
    typeof previous === "object" &&
    !Array.isArray(previous)
  ) {
    for (const [key, value] of Object.entries(updates)) {
      const before = detailValue(key, previous[key] ?? null);
      lines.push(
        `${DETAIL_LABELS[key] ?? key}: ${before || "none"} to ${detailValue(key, value ?? null)}`,
      );
    }
  }
  for (const [key, value] of Object.entries(details)) {
    if (["check_in", "check_out", "previous", "updates"].includes(key))
      continue;
    let text = detailValue(key, value ?? null);
    // Staff see inquiries as Open or Resolved only.
    if (table === "inquiries" && key === "status")
      text = text === "resolved" || text === "closed" ? "resolved" : "open";
    if (text) lines.push(`${DETAIL_LABELS[key] ?? key}: ${text}`);
  }
  return lines;
}

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<AuditFilters>({
    actor: "",
    action: "",
    from: "",
    to: "",
  });
  // Typing updates `filters` at once; the query follows after a short pause.
  const [applied, setApplied] = useState(filters);
  const [data, setData] = useState<{
    key: string;
    rows: AuditLogEntry[];
    total: number;
  } | null>(null);
  const [error, setError] = useState(false);
  const requestKey = `${page}|${JSON.stringify(applied)}`;

  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), 300);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    let mounted = true;
    getAuditLog(page, applied)
      .then((result) => {
        if (!mounted) return;
        setData({ key: requestKey, ...result });
        setError(false);
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, [page, applied, requestKey]);

  function changeFilter(change: Partial<AuditFilters>) {
    setFilters((current) => ({ ...current, ...change }));
    setPage(1);
  }

  const loading = !error && data?.key !== requestKey;
  const pageCount = Math.max(
    1,
    Math.ceil((data?.total ?? 0) / AUDIT_PAGE_SIZE),
  );

  return (
    <section className="space-y-6">
      <Head title="Audit log" />
      <PageHeader
        title="Audit log"
        description="Staff actions, newest first. Times are Asia/Manila."
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          id="audit-actor"
          label="Actor email contains"
          value={filters.actor}
          onChange={(event) => changeFilter({ actor: event.target.value })}
        />
        <Select
          id="audit-action"
          label="Action"
          value={filters.action}
          onChange={(event) => changeFilter({ action: event.target.value })}
        >
          <option value="">All actions</option>
          {Object.entries(ACTION_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <Input
          id="audit-from"
          label="From"
          type="date"
          value={filters.from}
          onChange={(event) => changeFilter({ from: event.target.value })}
        />
        <Input
          id="audit-to"
          label="To"
          type="date"
          value={filters.to}
          onChange={(event) => changeFilter({ to: event.target.value })}
        />
      </div>
      <Button
        variant="outline"
        disabled={!Object.values(filters).some(Boolean)}
        onClick={() =>
          changeFilter({ actor: "", action: "", from: "", to: "" })
        }
      >
        Clear filters
      </Button>
      {error ? (
        <EmptyState
          headingLevel={2}
          role="alert"
          title="We were unable to load the audit log"
          description="Check your connection and try again."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setError(false);
                setApplied({ ...applied });
              }}
            >
              Try again
            </Button>
          }
        />
      ) : loading ? (
        <Skeleton className="h-64 w-full" label="Loading audit log" />
      ) : data && data.rows.length === 0 ? (
        <EmptyState
          headingLevel={2}
          title="No matching activity"
          description="Change or clear the filters to see more."
        />
      ) : (
        <>
          <div
            className="overflow-x-auto rounded-card border border-rule bg-surface"
            tabIndex={0}
            role="region"
            aria-label="Audit log entries"
          >
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">Audit log entries</caption>
              <thead className="border-b border-rule bg-paper text-ink-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    When
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Actor
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {data?.rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-rule last:border-0"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      {whenFormat.format(new Date(row.created_at))}
                    </td>
                    <td className="px-4 py-3">
                      {row.actor_email}
                      <span className="block text-sm text-ink-muted">
                        {ROLE_LABELS[row.actor_role ?? ""] ?? row.actor_role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {actionLabel(row.action)}
                      {row.target_table && (
                        <span className="block text-sm text-ink-muted">
                          {TARGET_LABELS[row.target_table] ?? row.target_table}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      {auditDetails(row.target_details, row.target_table).map(
                        (line) => (
                          <span key={line} className="block">
                            {line}
                          </span>
                        ),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            onPageChange={setPage}
            label="entries"
          />
        </>
      )}
    </section>
  );
}
