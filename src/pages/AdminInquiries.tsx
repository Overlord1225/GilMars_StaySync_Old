import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Pagination } from "@/components/ui/Pagination";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/features/auth/useAuth";
import {
  addInquiryReply,
  getAllInquiries,
  hideInquiry,
  getAllProfiles,
  getInquiryReplies,
  updateInquiry,
} from "@/lib/db";
import { useInquiriesRealtime } from "@/hooks/useRealtime";
import { formatStayDate } from "@/lib/format";
import { categoryLabels, statusLabels } from "@/lib/inquiryLabels";
import type {
  Inquiry,
  InquiryCategory,
  InquiryReply,
  InquiryStatus,
  Profile,
} from "@/lib/types";

const categories: InquiryCategory[] = [
  "booking_request",
  "availability_inquiry",
  "general_question",
  "complaint",
];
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
      <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
        {tabs.map(([id, label]) => (
          <Button
            key={id}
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
      <div className="max-w-xs">
        <Select
          id="inquiry-status-filter"
          label="Status"
          value={filterStatus}
          onChange={(event) => setFilterStatus(event.target.value)}
        >
          <option value="all">All statuses</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {statusLabels[status]}
            </option>
          ))}
        </Select>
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
              <li key={row.id} className="space-y-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-ink-muted">
                      {row.guest_id
                        ? (names.get(row.guest_id) ?? "Guest")
                        : `${row.contact_name} · Guest (no account)`}{" "}
                      · {formatStayDate((row.created_at ?? "").slice(0, 10))}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {row.contact_email ??
                        profiles.find((item) => item.id === row.guest_id)
                          ?.email}
                      {row.preferred_check_in &&
                        ` · Preferred dates: ${formatStayDate(row.preferred_check_in)}${row.preferred_check_out ? ` to ${formatStayDate(row.preferred_check_out)}` : ""}`}
                    </p>
                    <h2 className="mt-1 font-heading text-xl text-brand-dark">
                      {row.subject || "Guest message"}
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={row.status} />
                    <Button
                      variant="danger"
                      disabled={busyId === row.id}
                      aria-label={`Delete inquiry: ${row.subject || "Guest message"}`}
                      onClick={() => setDeleteTarget(row)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-6 text-ink">
                  {row.message}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    id={`category-${row.id}`}
                    label="Category"
                    value={row.category ?? "general_question"}
                    disabled={busyId === row.id}
                    onChange={(event) =>
                      void save(row, {
                        category: event.target.value as InquiryCategory,
                      })
                    }
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {categoryLabels[category]}
                      </option>
                    ))}
                  </Select>
                  <Select
                    id={`status-${row.id}`}
                    label="Status"
                    value={row.status}
                    disabled={busyId === row.id}
                    onChange={(event) =>
                      void save(row, {
                        status: event.target.value as InquiryStatus,
                      })
                    }
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </Select>
                </div>
                {replies
                  .filter((reply) => reply.inquiry_id === row.id)
                  .map((reply) => (
                    <div
                      key={reply.id}
                      className="rounded-card bg-brand-light p-3 text-sm"
                    >
                      <p className="text-xs font-semibold text-brand-dark">
                        {reply.from_guest ? "Guest" : "Staff reply"} ·{" "}
                        {formatStayDate(reply.created_at.slice(0, 10))}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-ink">
                        {reply.message}
                      </p>
                    </div>
                  ))}
                {row.guest_id ? (
                  <form
                    className="space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void sendReply(row);
                    }}
                  >
                    <Textarea
                      id={`reply-${row.id}`}
                      label="Reply to guest"
                      maxLength={2000}
                      value={drafts[row.id] ?? ""}
                      onChange={(event) =>
                        setDrafts({ ...drafts, [row.id]: event.target.value })
                      }
                    />
                    <Button
                      type="submit"
                      disabled={
                        busyId === row.id || !(drafts[row.id] ?? "").trim()
                      }
                    >
                      Send reply
                    </Button>
                  </form>
                ) : (
                  <a
                    className={buttonClass("outline")}
                    href={`mailto:${row.contact_email}`}
                  >
                    Reply by email
                  </a>
                )}
                {row.category_source === "auto" && (
                  <p className="text-xs text-ink-muted">
                    {row.matched_keywords.length
                      ? `Sorted automatically. Matched: ${row.matched_keywords.join(", ")}`
                      : "No keyword matched, so it is filed as a general question."}
                  </p>
                )}
                {(row.guest_category && row.guest_category !== row.category) ||
                row.category_source === "admin" ? (
                  <p className="text-xs text-ink-muted">
                    {row.guest_category &&
                      row.guest_category !== row.category &&
                      `Guest chose: ${categoryLabels[row.guest_category]}. `}
                    {row.category_source === "admin" && (
                      <span className="font-medium text-brand-dark">
                        Corrected by admin
                      </span>
                    )}
                  </p>
                ) : null}
              </li>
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
