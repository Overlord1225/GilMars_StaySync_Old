import { PageState } from "@/components/ui/PageState";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { InquiryCard } from "@/components/admin/InquiryCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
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
import { isOpen } from "@/lib/inquiryState";
import { DEFAULT_DOWN_PAYMENT } from "@/lib/policies";
import type {
  BookingRule,
  Inquiry,
  InquiryCategory,
  InquiryReply,
  InquiryStatus,
  Profile,
  Reservation,
  Unit,
} from "@/lib/types";

type StatusFilter = "open" | "resolved" | "all";
type Tab = "all" | InquiryCategory;
// Concerns first: the same priority the categorizer uses.
const tabs: [Tab, string][] = [
  ["all", "All"],
  ["complaint", "Concerns"],
  ["booking_request", "Booking requests"],
  ["availability_inquiry", "Availability"],
  ["general_question", "General"],
];
const inTab = (row: Inquiry, tab: Tab) => tab === "all" || row.category === tab;
const inStatus = (row: Inquiry, filter: StatusFilter) =>
  filter === "all" || (filter === "open") === isOpen(row.status);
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
  const [rules, setRules] = useState<BookingRule>();
  const [tab, setTab] = useState<Tab>("all");
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<StatusFilter>("open");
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
      const [unitRows, bookingRows, bookingRules] = await Promise.all([
        getAllUnits().catch(() => []),
        getStaffReservations().catch(() => undefined),
        getBookingRules().catch(() => undefined),
      ]);
      setUnits(unitRows);
      setReservations(bookingRows);
      setRules(bookingRules);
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
        : inTab(row, tab) && inStatus(row, filterStatus),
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

  async function setStatus(row: Inquiry, status: InquiryStatus) {
    setBusyId(row.id);
    try {
      await updateInquiry(row.id, { status });
      setRows((current) =>
        current.map((item) =>
          item.id === row.id ? { ...item, status } : item,
        ),
      );
      showToast(
        status === "resolved" ? "Inquiry resolved." : "Inquiry reopened.",
        "success",
      );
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

  const unresolved = shown.filter((row) => isOpen(row.status));

  async function resolveShown() {
    setBusyId("bulk");
    try {
      await Promise.all(
        unresolved.map((row) => updateInquiry(row.id, { status: "resolved" })),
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

  async function sendReply(row: Inquiry, text: string) {
    const message = text.trim();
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

  if (loading) return <PageState title="Inquiries" />;
  if (error)
    return (
      <PageState
        title="Inquiries"
        error={{
          title: "Inbox did not load",
          description: error,
          onRetry: () => setReload((value) => value + 1),
        }}
      />
    );

  return (
    <section className="space-y-6">
      <PageHeader
        title="Inquiries"
        actions={
          unresolved.length > 0 ? (
            <Button
              variant="outline"
              disabled={busyId === "bulk"}
              onClick={() => setBulkOpen(true)}
            >
              Resolve shown ({unresolved.length})
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SegmentedControl
          label="Category"
          options={tabs.map(([id, label]) => {
            const count = rows.filter(
              (row) => inStatus(row, filterStatus) && inTab(row, id),
            ).length;
            return [id, `${label} (${count})`] as const;
          })}
          value={tab}
          onChange={(id) => {
            setTab(id);
            setPage(1);
            if (pinnedId) setSearchParams({}, { replace: true });
          }}
        />
        <SegmentedControl
          label="Status"
          options={[
            ["open", "Open"],
            ["resolved", "Resolved"],
            ["all", "All"],
          ]}
          value={filterStatus}
          onChange={(value) => {
            setFilterStatus(value);
            setPage(1);
            if (pinnedId) setSearchParams({}, { replace: true });
          }}
        />
      </div>
      {pinnedId && (
        <p className="text-sm text-ink-muted">
          Showing one inquiry.{" "}
          <Button
            variant="link"
            onClick={() => setSearchParams({}, { replace: true })}
          >
            Show all inquiries
          </Button>
        </p>
      )}
      {!filtered.length ? (
        <EmptyState
          headingLevel={2}
          title={
            !rows.length
              ? "No inquiries yet."
              : filterStatus === "open" && tab === "all"
                ? "No open inquiries."
                : "No inquiries match these filters."
          }
          action={
            rows.length ? (
              <Button
                variant="outline"
                onClick={() => {
                  setTab("all");
                  setFilterStatus("all");
                  setPage(1);
                  if (pinnedId) setSearchParams({}, { replace: true });
                }}
              >
                Show all inquiries
              </Button>
            ) : undefined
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
                downPayment={Number(
                  rules?.deposit_amount ?? DEFAULT_DOWN_PAYMENT,
                )}
                rules={rules}
                today={todayManila()}
                draft={drafts[row.id]}
                busy={busyId === row.id}
                onDraft={(value) =>
                  setDrafts((current) => ({ ...current, [row.id]: value }))
                }
                onReply={(text) => void sendReply(row, text)}
                onStatus={(status) => void setStatus(row, status)}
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
      {rows.length > 0 && (
        // Bulk delete sits at the end, outlined: hard to hit by mistake.
        <div className="border-t border-rule pt-4">
          <Button
            variant="outline"
            className="text-danger-700!"
            disabled={busyId === "bulk"}
            onClick={() => setDeleteAllOpen(true)}
          >
            Delete all inquiries ({rows.length})
          </Button>
        </div>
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
        tone="primary"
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
        cancelLabel="Keep inquiries"
      />
    </section>
  );
}
