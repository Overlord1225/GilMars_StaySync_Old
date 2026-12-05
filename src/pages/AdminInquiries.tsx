import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { InquiryCard } from "@/components/admin/InquiryCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/features/auth/useAuth";
import {
  addInquiryReply,
  getAllInquiries,
  hideInquiry,
  getAllProfiles,
  getAllUnits,
  getBookingRules,
  getInquiryReplies,
  getStaffReservations,
  updateInquiry,
} from "@/lib/db";
import {
  useInquiriesRealtime,
  useReservationsRealtime,
} from "@/hooks/useRealtime";
import { todayManila } from "@/lib/dates";
import { adminStatusLabels } from "@/lib/inquiryLabels";
import { DEFAULT_DOWN_PAYMENT } from "@/lib/policies";
import type {
  Inquiry,
  InquiryCategory,
  InquiryReply,
  InquiryStatus,
  Profile,
  Reservation,
  Unit,
} from "@/lib/types";

const statuses: InquiryStatus[] = ["new", "in_progress", "resolved"];

type Tab = "attention" | "all" | InquiryCategory;
// Concerns first: the same priority the categorizer uses.
const tabs: [Tab, string][] = [
  ["attention", "Needs attention"],
  ["complaint", "Concerns"],
  ["booking_request", "Booking requests"],
  ["availability_inquiry", "Availability"],
  ["general_question", "General"],
  ["all", "All"],
];
const inTab = (row: Inquiry, tab: Tab) =>
  tab === "all" ||
  (tab === "attention" ? row.status !== "resolved" : row.category === tab);
const PAGE_SIZE = 10;

export default function AdminInquiries() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [replies, setReplies] = useState<InquiryReply[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Inquiry[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>();
  const [downPayment, setDownPayment] = useState(DEFAULT_DOWN_PAYMENT);
  const [tab, setTab] = useState<Tab>("attention");
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Inquiry | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const pinnedId = searchParams.get("id");

  const load = useCallback(async () => {
    try {
      const [inquiries, guests, replyRows] = await Promise.all([
        getAllInquiries(),
        getAllProfiles(),
        getInquiryReplies(),
      ]);
      // Availability is secondary: the inbox still loads without it.
      const [unitRows, bookingRows, rules] = await Promise.all([
        getAllUnits().catch(() => []),
        getStaffReservations().catch(() => undefined),
        getBookingRules().catch(() => undefined),
      ]);
      setUnits(unitRows);
      setReservations(bookingRows);
      if (rules) setDownPayment(Number(rules.deposit_amount));
      setReplies(replyRows);
      setError("");
      setRows(inquiries);
      setProfiles(guests);
    } catch {
      setError(
        "We were unable to load the inquiry inbox. Check your staff access and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load, reload]);
  useInquiriesRealtime(() => setReload((value) => value + 1));
  useReservationsRealtime(() => setReload((value) => value + 1));

  const names = useMemo(
    () =>
      new Map(
        profiles.map((profile) => [
          profile.id,
          profile.full_name || profile.email,
        ]),
      ),
    [profiles],
  );
  const filtered = rows
    .filter((row) =>
      pinnedId
        ? row.id === pinnedId
        : inTab(row, tab) &&
          (filterStatus === "all" || row.status === filterStatus),
    )
    .sort(
      (a, b) =>
        Number(b.category === "complaint" && b.status !== "resolved") -
        Number(a.category === "complaint" && a.status !== "resolved"),
    );

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const shown = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  async function save(
    row: Inquiry,
    changes: Partial<Pick<Inquiry, "category" | "status">>,
  ) {
    setBusyId(row.id);
    try {
      await updateInquiry(row.id, {
        category: changes.category ?? row.category,
        status: changes.status ?? row.status,
      });
      setRows((current) =>
        current.map((item) =>
          item.id === row.id
            ? {
                ...item,
                ...changes,
                ...(changes.category && changes.category !== row.category
                  ? { category_source: "admin" }
                  : {}),
              }
            : item,
        ),
      );
      showToast("Inquiry updated.", "success");
    } catch {
      showToast("The inquiry could not be updated. Please try again.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(row: Inquiry) {
    setBusyId(row.id);
    try {
      await hideInquiry(row.id);
      setRows((current) => current.filter((item) => item.id !== row.id));
      showToast("Inquiry deleted.", "success");
    } catch {
      showToast("The inquiry could not be deleted. Please try again.", "error");
    } finally {
      setBusyId(null);
      setDeleteTarget(null);
    }
  }

  async function removeAll() {
    setBusyId("bulk");
    try {
      await Promise.all(rows.map((row) => hideInquiry(row.id)));
      showToast(`${rows.length} inquiries deleted.`, "success");
      setRows([]);
    } catch {
      showToast(
        "Some inquiries could not be deleted. Reload and check.",
        "error",
      );
      setReload((value) => value + 1);
    } finally {
      setBusyId(null);
      setDeleteAllOpen(false);
    }
  }

  const unresolved = shown.filter((row) => row.status !== "resolved");

  async function resolveShown() {
    setBusyId("bulk");
    try {
      await Promise.all(
        unresolved.map((row) =>
          updateInquiry(row.id, {
            category: row.category,
            status: "resolved",
          }),
        ),
      );
      const ids = new Set(unresolved.map((row) => row.id));
      setRows((current) =>
        current.map((item) =>
          ids.has(item.id) ? { ...item, status: "resolved" } : item,
        ),
      );
      showToast(`${ids.size} inquiries marked resolved.`, "success");
    } catch {
      showToast(
        "Some inquiries could not be updated. Reload and check.",
        "error",
      );
      setReload((value) => value + 1);
    } finally {
      setBusyId(null);
      setBulkOpen(false);
    }
  }

  async function sendReply(row: Inquiry) {
    const message = (drafts[row.id] ?? "").trim();
    if (!message || !user) return;
    setBusyId(row.id);
    try {
      await addInquiryReply(row.id, user.id, message);
      setDrafts((current) => ({ ...current, [row.id]: "" }));
      setReplies(await getInquiryReplies());
      setReload((value) => value + 1);
      showToast("Reply sent.", "success");
    } catch {
      showToast("The reply could not be sent. Please try again.", "error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading)
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-44 w-full rounded-card" />
      </div>
    );
  if (error)
    return (
      <EmptyState
        title="Inbox did not load"
        description={error}
        action={
          <Button
            variant="outline"
            onClick={() => setReload((value) => value + 1)}
          >
            Try again
          </Button>
        }
      />
    );

  return (
    <section className="space-y-6">
      <PageHeader
        title="Inquiry inbox"
        actions={
          <>
            <Button
              variant="outline"
              disabled={unresolved.length === 0 || busyId === "bulk"}
              onClick={() => setBulkOpen(true)}
            >
              Resolve shown ({unresolved.length})
            </Button>
            <Button
              variant="danger"
              disabled={rows.length === 0 || busyId === "bulk"}
              onClick={() => setDeleteAllOpen(true)}
            >
              Delete all ({rows.length})
            </Button>
          </>
        }
      />
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
        <div
          className="flex flex-1 flex-wrap gap-2"
          role="group"
          aria-label="Category"
        >
          {tabs.map(([id, label]) => (
            <Button
              key={id}
              className="px-3! text-sm"
              variant={tab === id ? "primary" : "outline"}
              aria-pressed={tab === id}
              onClick={() => {
                setTab(id);
                setPage(1);
                if (pinnedId) setSearchParams({}, { replace: true });
              }}
            >
              {label} (
              {id === "all"
                ? rows.length
                : rows.filter(
                    (row) => row.status !== "resolved" && inTab(row, id),
                  ).length}
              )
            </Button>
          ))}
        </div>
        <select
          aria-label="Filter by status"
          value={filterStatus}
          onChange={(event) => setFilterStatus(event.target.value)}
          className="min-h-11 shrink-0 rounded-control border border-rule-strong bg-surface px-3 text-sm text-ink pointer-coarse:min-h-12"
        >
          <option value="all">All statuses</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {adminStatusLabels[status]}
            </option>
          ))}
        </select>
      </div>
      {pinnedId && (
        <p className="mb-4 text-sm text-ink-muted">
          Showing one inquiry.{" "}
          <button
            type="button"
            className="font-medium text-brand underline"
            onClick={() => setSearchParams({}, { replace: true })}
          >
            Show all inquiries
          </button>
        </p>
      )}
      {!filtered.length ? (
        <EmptyState
          headingLevel={2}
          title={
            rows.length
              ? "No inquiries match these filters."
              : "No inquiries yet."
          }
        />
      ) : (
        <Card as="section" padded={false} aria-label="Inquiries">
          <ul className="divide-y divide-rule">
            {shown.map((row) => (
              <InquiryCard
                key={row.id}
                inquiry={row}
                guestName={
                  row.guest_id
                    ? (names.get(row.guest_id) ?? "Guest")
                    : (row.contact_name ?? "Guest")
                }
                email={
                  row.contact_email ??
                  profiles.find((item) => item.id === row.guest_id)?.email ??
                  ""
                }
                replies={replies.filter((reply) => reply.inquiry_id === row.id)}
                units={units}
                reservations={reservations}
                downPayment={downPayment}
                today={todayManila()}
                draft={drafts[row.id] ?? ""}
                busy={busyId === row.id}
                onDraft={(value) =>
                  setDrafts((current) => ({ ...current, [row.id]: value }))
                }
                onReply={() => void sendReply(row)}
                onChange={(changes) => void save(row, changes)}
                onDelete={() => setDeleteTarget(row)}
              />
            ))}
          </ul>
        </Card>
      )}
      {pageCount > 1 && (
        <Pagination
          page={currentPage}
          pageCount={pageCount}
          onPageChange={setPage}
          label="inquiries"
        />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void remove(deleteTarget);
        }}
        loading={Boolean(deleteTarget) && busyId === deleteTarget?.id}
        title="Delete this inquiry?"
        consequence="It disappears for you and the guest. This cannot be undone here."
        confirmLabel="Delete inquiry"
        cancelLabel="Keep inquiry"
      />
      <ConfirmDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onConfirm={() => void resolveShown()}
        loading={busyId === "bulk"}
        title="Mark these inquiries resolved?"
        consequence={`${unresolved.length} inquiries currently shown will be marked resolved. Guests see the new status.`}
        confirmLabel="Mark resolved"
        cancelLabel="Cancel"
      />
      <ConfirmDialog
        open={deleteAllOpen}
        onClose={() => setDeleteAllOpen(false)}
        onConfirm={() => void removeAll()}
        loading={busyId === "bulk"}
        title="Delete all inquiries?"
        consequence={`All ${rows.length} inquiries, including any hidden by the filters, disappear for you and the guests. This cannot be undone here.`}
        confirmLabel="Delete all"
        cancelLabel="Keep them"
      />
    </section>
  );
}
