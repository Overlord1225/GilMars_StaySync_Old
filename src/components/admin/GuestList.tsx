import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/useToast";
import {
  clearDeletionRequest,
  getAllProfiles,
  getDeletionRequests,
} from "@/lib/db";
import { supabase } from "@/lib/supabase";
import type { DeletionRequest, Profile } from "@/lib/types";

type GuestListProps = {
  /** Preloaded guest profiles from a parent that already fetched `profiles`. */
  guests?: Profile[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onGuestChange?: (
    guestId: string,
    updates: { is_active: boolean; deactivation_reason: string | null },
  ) => void;
  deletionRequests?: DeletionRequest[];
  onDeletionHandled?: (guestId: string) => void;
};

/** Guest records: used by the admin Guests page and the owner's Accounts tab. */
export function GuestList({
  guests: controlledGuests,
  loading: controlledLoading,
  error: controlledError,
  onRetry,
  onGuestChange,
  deletionRequests: controlledRequests,
  onDeletionHandled,
}: GuestListProps = {}) {
  const { showToast } = useToast();
  const hasControlledGuests = controlledGuests !== undefined;
  const hasControlledRequests = controlledRequests !== undefined;
  const [fetchedRows, setFetchedRows] = useState<Profile[]>([]);
  const [fetchedRequests, setFetchedRequests] = useState<DeletionRequest[]>([]);
  const [fetchedLoading, setFetchedLoading] = useState(!hasControlledGuests);
  const [fetchedError, setFetchedError] = useState("");
  const [target, setTarget] = useState<Profile | null>(null);
  const [saving, setSaving] = useState(false);
  const [handlingId, setHandlingId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get("q") ?? "");
  const [reason, setReason] = useState("");
  const [reload, setReload] = useState(0);

  const load = useCallback(async () => {
    if (hasControlledGuests) {
      if (!hasControlledRequests) {
        const deletionRequests = await getDeletionRequests().catch(() => []);
        setFetchedRequests(deletionRequests);
      }
      setFetchedLoading(false);
      return;
    }
    try {
      const [profiles, deletionRequests] = await Promise.all([
        getAllProfiles(),
        // Optional: the guest list still works without request data.
        getDeletionRequests().catch(() => []),
      ]);
      setFetchedRows(profiles.filter((profile) => profile.role === "guest"));
      setFetchedRequests(deletionRequests);
      setFetchedError("");
    } catch {
      setFetchedError("We were unable to load guests. Please try again.");
    } finally {
      setFetchedLoading(false);
    }
  }, [hasControlledGuests, hasControlledRequests]);
  useEffect(() => {
    if (hasControlledGuests && hasControlledRequests) return;
    void Promise.resolve().then(load);
  }, [hasControlledGuests, hasControlledRequests, load, reload]);

  const rows = controlledGuests ?? fetchedRows;
  const requests = controlledRequests ?? fetchedRequests;
  const loading = controlledLoading ?? fetchedLoading;
  const error = controlledError ?? fetchedError;

  const filtered = useMemo(
    () =>
      rows.filter((row) =>
        `${row.full_name} ${row.email}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [rows, query],
  );

  const deletionFor = (guestId: string) =>
    requests.find((item) => item.guest_id === guestId);

  async function markHandled(guestId: string) {
    if (handlingId) return;
    setHandlingId(guestId);
    try {
      await clearDeletionRequest(guestId);
      if (onDeletionHandled) onDeletionHandled(guestId);
      else
        setFetchedRequests((current) =>
          current.filter((item) => item.guest_id !== guestId),
        );
      showToast("Deletion request marked as handled.", "success");
    } catch {
      showToast(
        "We were unable to clear that request. Please try again.",
        "error",
      );
    } finally {
      setHandlingId(null);
    }
  }

  const closeDialog = () => {
    setTarget(null);
    setReason("");
  };

  async function changeStatus() {
    if (!target || saving) return;
    const trimmedReason = reason.trim();
    if (target.is_active && trimmedReason.length < 3) return;
    setSaving(true);
    const { error: updateError } = await supabase
      .from("profiles")
      .update(
        target.is_active
          ? { is_active: false, deactivation_reason: trimmedReason }
          : { is_active: true },
      )
      .eq("id", target.id);
    if (updateError)
      showToast(
        "We were unable to change that guest’s status. Please try again.",
        "error",
      );
    else {
      // The audit row is written by the profiles_audit_staff_changes trigger.
      showToast(
        target.is_active
          ? "Guest account deactivated."
          : "Guest account reactivated.",
        "success",
      );
      const updates = {
        is_active: !target.is_active,
        deactivation_reason: target.is_active ? trimmedReason : null,
      };
      if (onGuestChange) onGuestChange(target.id, updates);
      else
        setFetchedRows((current) =>
          current.map((row) =>
            row.id === target.id ? { ...row, ...updates } : row,
          ),
        );
      closeDialog();
    }
    setSaving(false);
  }

  if (loading)
    return (
      <Skeleton label="Loading guests" className="h-40 w-full rounded-card" />
    );
  if (error)
    return (
      <EmptyState
        title="Guest records did not load"
        description={error}
        action={
          <Button
            variant="outline"
            onClick={() => {
              if (onRetry) onRetry();
              else setReload((value) => value + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );

  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <Input
          id="guest-search"
          type="search"
          label="Search guests"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name or email"
        />
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          title={
            rows.length === 0
              ? "No guests yet."
              : "No guests match your search."
          }
        />
      ) : (
        <Card as="section" padded={false} aria-label="Guests">
          <ul className="divide-y divide-rule">
            {filtered.map((profile) => (
              <li
                key={profile.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
              >
                <div>
                  <h2 className="font-heading text-lg text-brand-dark">
                    {profile.full_name || "Unnamed guest"}
                  </h2>
                  <p className="text-sm text-ink-muted">{profile.email}</p>
                  <Badge
                    variant={profile.is_active ? "success" : "default"}
                    className="mt-1"
                  >
                    {profile.is_active ? "Active" : "Deactivated"}
                  </Badge>
                  {!profile.is_active && profile.deactivation_reason && (
                    <p className="mt-1 text-sm text-ink-muted">
                      Reason: {profile.deactivation_reason}
                    </p>
                  )}
                  {deletionFor(profile.id) && (
                    <p className="mt-2 text-sm text-warning-800">
                      Asked to delete their account
                      {deletionFor(profile.id)?.reason
                        ? `: ${deletionFor(profile.id)?.reason}`
                        : "."}{" "}
                      <Button
                        variant="link"
                        disabled={Boolean(handlingId)}
                        onClick={() => void markHandled(profile.id)}
                      >
                        Mark handled
                      </Button>
                    </p>
                  )}
                </div>
                <Button
                  variant={profile.is_active ? "dangerOutline" : "outline"}
                  onClick={() => setTarget(profile)}
                >
                  {profile.is_active ? "Deactivate" : "Reactivate"}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        onClose={closeDialog}
        onConfirm={() => void changeStatus()}
        loading={saving}
        confirmDisabled={Boolean(target?.is_active) && reason.trim().length < 3}
        title={
          target?.is_active
            ? "Deactivate this guest?"
            : "Reactivate this guest?"
        }
        consequence={
          target?.is_active
            ? "This guest can no longer sign in, send inquiries or reserve. Their pending reservations are rejected and their upcoming confirmed ones are cancelled."
            : "This guest can sign in, send inquiries and reserve again. Closed reservations are not restored."
        }
        confirmLabel={
          target?.is_active ? "Deactivate guest" : "Reactivate guest"
        }
        tone={target?.is_active ? "danger" : "primary"}
      >
        {target?.is_active && (
          <Textarea
            id="deactivate-reason"
            label="Reason for deactivating"
            hint="The guest sees this reason when they try to sign in. It is also saved to the audit log."
            required
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </ConfirmDialog>
    </div>
  );
}
