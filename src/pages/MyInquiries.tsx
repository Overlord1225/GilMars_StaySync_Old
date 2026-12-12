import { PageState } from "@/components/ui/PageState";
import { isOpen } from "@/lib/inquiryState";
import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../components/ui/Badge";
import { buttonClass } from "../components/ui/buttonStyles";
import { useAuth } from "../features/auth/useAuth";
import { getInquiriesByGuest, getInquiryReplies } from "../lib/db";
import { formatStayDate } from "../lib/format";
import { manilaDate } from "../lib/dates";
import { GuestReply } from "../components/public/GuestReply";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { Pagination } from "../components/ui/Pagination";
import { useInquiriesRealtime, useRefreshOnFocus } from "../hooks/useRealtime";
import type { Inquiry, InquiryReply } from "../lib/types";

const PAGE_SIZE = 10;

export default function MyInquiries() {
  const { user } = useAuth();
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [replies, setReplies] = useState<InquiryReply[]>([]);
  // Per-browser convenience: replies newer than the last visit show "New reply".
  const [seenAt, setSeenAt] = useState<string | null>(null);
  // Set after the first load: a failed live reload then keeps what is on screen.
  const loaded = useRef(false);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    Promise.all([getInquiriesByGuest(user.id), getInquiryReplies()])
      .then(([rows, replyRows]) => {
        if (!mounted) return;
        loaded.current = true;
        setError("");
        setInquiries(rows);
        setReplies(replyRows);
        const key = `staysync:replies-seen:${user.id}`;
        try {
          const stored = localStorage.getItem(key);
          const latest = replyRows.reduce(
            (max, reply) => (reply.created_at > max ? reply.created_at : max),
            "",
          );
          if (latest) localStorage.setItem(key, latest);
          // Fixed for this visit, so a live reload does not clear the badge.
          setSeenAt(
            (current) =>
              current ?? stored ?? (latest || new Date(0).toISOString()),
          );
        } catch {
          // Storage can be blocked; the badge is optional.
        }
      })
      .catch(() => {
        if (mounted && !loaded.current)
          setError("We were unable to load your messages. Please try again.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [user, retry]);

  // A staff reply also touches its inquiry, so reload the replies with the rows.
  const reload = useCallback(() => setRetry((value) => value + 1), []);

  useInquiriesRealtime(reload, {
    filter: user ? `guest_id=eq.${user.id}` : undefined,
  });
  useRefreshOnFocus(reload);

  const retryLoad = () => {
    setError("");
    setLoading(true);
    setRetry((value) => value + 1);
  };
  const pageCount = Math.ceil(inquiries.length / PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(1, pageCount));
  const pageInquiries = inquiries.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  if (loading) return <PageState title="My inquiries" />;
  if (error)
    return (
      <PageState
        title="My inquiries"
        error={{
          title: "Inquiries did not load",
          description: error,
          onRetry: retryLoad,
        }}
      />
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="My inquiries"
        actions={
          inquiries.length ? (
            <Link to="/inquire" className={buttonClass("primary")}>
              Inquire now
            </Link>
          ) : undefined
        }
      />
      {!inquiries.length ? (
        <EmptyState
          headingLevel={2}
          title="No inquiries yet"
          description="Your inquiries to GilMars will appear here."
          action={
            <Link to="/inquire" className={buttonClass("primary")}>
              Inquire now
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="divide-y divide-rule">
            {pageInquiries.map((inquiry) => (
              <article key={inquiry.id} className="py-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-ink-muted">
                      Sent{" "}
                      {inquiry.created_at &&
                        formatStayDate(manilaDate(inquiry.created_at))}
                    </p>
                    <h2 className="mt-1 font-heading text-xl text-brand-dark">
                      {inquiry.subject || "Your message"}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {seenAt &&
                      replies.some(
                        (reply) =>
                          reply.inquiry_id === inquiry.id &&
                          !reply.from_guest &&
                          reply.created_at > seenAt,
                      ) && <Badge variant="info">New reply</Badge>}
                    <StatusBadge
                      status={isOpen(inquiry.status) ? "open" : "resolved"}
                    />
                  </div>
                </div>
                <div className="mt-4 max-w-3xl rounded-card rounded-tl-none bg-brand-light p-4">
                  <p className="text-xs font-semibold text-brand-dark">You</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">
                    {inquiry.message}
                  </p>
                </div>
                {replies
                  .filter((reply) => reply.inquiry_id === inquiry.id)
                  .map((reply) => (
                    <div
                      key={reply.id}
                      className="mt-3 max-w-3xl rounded-card rounded-tr-none border border-rule bg-paper p-4"
                    >
                      <p className="text-xs font-semibold text-brand-dark">
                        {reply.from_guest ? "You" : "GilMars"} ·{" "}
                        {formatStayDate(manilaDate(reply.created_at))}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-ink">
                        {reply.message}
                      </p>
                    </div>
                  ))}
                <GuestReply
                  inquiryId={inquiry.id}
                  defaultOpen={
                    replies
                      .filter((reply) => reply.inquiry_id === inquiry.id)
                      .at(-1)?.from_guest === false
                  }
                  onSent={reload}
                />
              </article>
            ))}
          </div>
          {pageCount > 1 && (
            <Pagination
              page={currentPage}
              pageCount={pageCount}
              onPageChange={setPage}
              label="inquiries"
            />
          )}
        </div>
      )}
    </div>
  );
}
