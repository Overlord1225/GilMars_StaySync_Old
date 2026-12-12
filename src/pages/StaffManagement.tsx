import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { buttonClass } from "@/components/ui/buttonStyles";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { GuestList } from "@/components/admin/GuestList";
import { Skeleton } from "@/components/ui/Skeleton";
import { Input } from "@/components/ui/Input";
import { PasswordToggle } from "@/components/ui/PasswordToggle";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/features/auth/useAuth";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/authSchemas";
import { auditLog, getDeletionRequests } from "@/lib/db";
import { supabase } from "@/lib/supabase";
import type { DeletionRequest, Profile, UserRole } from "@/lib/types";

type ProfileEdit = {
  role?: UserRole;
  is_active?: boolean;
  deactivation_reason?: string;
};

type PendingProfileChange = {
  profile: Profile;
  updates: ProfileEdit;
  title: string;
  consequence: string;
  confirmLabel: string;
};

export default function StaffManagement() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newStaff, setNewStaff] = useState({
    fullName: "",
    email: "",
    temporaryPassword: "",
  });
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showTemporaryPassword, setShowTemporaryPassword] = useState(false);
  const [activeTab, setActiveTab] = useState("admins");
  const [deletionRequests, setDeletionRequests] = useState<DeletionRequest[]>(
    [],
  );
  const [pendingChange, setPendingChange] =
    useState<PendingProfileChange | null>(null);
  const [reason, setReason] = useState("");
  const [passwordTarget, setPasswordTarget] = useState<Profile | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const fetchAccounts = useCallback(async () => {
    const [profilesResult, requests] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: true }),
      getDeletionRequests().catch(() => []),
    ]);
    return { ...profilesResult, requests };
  }, []);

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError, requests } = await fetchAccounts();
    if (queryError)
      setError("We were unable to load accounts. Please try again.");
    else {
      setStaff(data ?? []);
      setDeletionRequests(requests);
    }
    setLoading(false);
  }, [fetchAccounts]);

  useEffect(() => {
    let active = true;
    void fetchAccounts().then(({ data, error: queryError, requests }) => {
      if (!active) return;
      if (queryError)
        setError("We were unable to load accounts. Please try again.");
      else {
        setStaff(data ?? []);
        setDeletionRequests(requests);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchAccounts]);

  async function updateStaff(
    profile: Profile,
    updates: ProfileEdit,
  ): Promise<boolean> {
    if (!user || profile.id === user.id) return false;
    setSavingId(profile.id);
    setError("");
    const { error: updateError } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", profile.id);
    if (updateError) {
      setError(
        "We were unable to update this staff account. Please try again.",
      );
      setSavingId(null);
      return false;
    }
    await loadStaff();
    setSavingId(null);
    showToast("Account updated.", "success");
    // The audit row is written by the profiles_audit_staff_changes trigger.
    return true;
  }

  const deactivating = pendingChange?.updates.is_active === false;

  function closePendingChange() {
    setPendingChange(null);
    setReason("");
  }

  async function confirmChange() {
    if (!pendingChange || savingId) return;
    const trimmed = reason.trim();
    if (deactivating && trimmed.length < 3) return;
    const saved = await updateStaff(
      pendingChange.profile,
      deactivating
        ? { ...pendingChange.updates, deactivation_reason: trimmed }
        : pendingChange.updates,
    );
    if (saved) closePendingChange();
  }

  async function createStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    if (creating) return;
    setCreating(true);
    setError("");
    const { error: createError } = await supabase.functions.invoke(
      "create-staff",
      { body: newStaff },
    );
    if (createError) {
      // The function explains the refusal in its response body.
      const response = (createError as { context?: Response }).context;
      const detail = await response
        ?.json()
        .then((body: { error?: string }) => body.error)
        .catch(() => undefined);
      setError(
        detail
          ? `The admin account could not be created: ${detail}`
          : "The admin account could not be created. Please try again.",
      );
    } else {
      const createdEmail = newStaff.email;
      const createdName = newStaff.fullName;
      setNewStaff({ fullName: "", email: "", temporaryPassword: "" });
      setShowTemporaryPassword(false);
      await loadStaff();
      showToast("Admin account created.", "success");
      setAdding(false);
      setActiveTab("admins");
      void auditLog({
        action: "staff.create",
        targetTable: "profiles",
        targetDetails: { email: createdEmail, full_name: createdName },
      }).catch(() => undefined);
    }
    setCreating(false);
  }

  function closePasswordDialog() {
    setPasswordTarget(null);
    setNewPassword("");
    setShowNewPassword(false);
  }

  async function updatePassword() {
    const profile = passwordTarget;
    if (!profile || updatingPassword) return;
    if (newPassword.length < PASSWORD_MIN_LENGTH) return;
    setUpdatingPassword(true);
    const { error: updateError } = await supabase.functions.invoke(
      "update-staff-password",
      { body: { userId: profile.id, password: newPassword } },
    );
    if (updateError) {
      // The function explains the refusal in its response body.
      const response = (updateError as { context?: Response }).context;
      const detail = await response
        ?.json()
        .then((body: { error?: string }) => body.error)
        .catch(() => undefined);
      showToast(
        detail ?? "The password could not be updated. Please try again.",
        "error",
      );
    } else {
      showToast(`Password updated for ${profile.email}.`, "success");
      closePasswordDialog();
      void auditLog({
        action: "staff.update_password",
        targetTable: "profiles",
        targetId: profile.id,
      }).catch(() => undefined);
    }
    setUpdatingPassword(false);
  }

  const admins = useMemo(
    () => staff.filter((p) => p.role !== "guest"),
    [staff],
  );
  const guests = useMemo(
    () =>
      staff
        .filter((p) => p.role === "guest")
        .sort((a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? "")),
    [staff],
  );
  const guestCount = guests.length;
  const accountList = (rows: Profile[], empty: string, label: string) =>
    loading ? (
      <Skeleton label="Loading accounts" className="h-40 w-full rounded-card" />
    ) : error && !staff.length ? (
      <EmptyState
        title="Accounts did not load"
        action={
          <Button variant="outline" onClick={() => void loadStaff()}>
            Try again
          </Button>
        }
      />
    ) : rows.length === 0 ? (
      <EmptyState title={empty} />
    ) : (
      <Card as="section" padded={false} aria-label={label}>
        <ul className="divide-y divide-rule">
          {rows.map((profile) => {
            return (
              <li
                key={profile.id}
                className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5"
              >
                <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-lg text-brand-dark">
                      {profile.full_name || "Unnamed account"}
                    </h2>
                    {profile.id === user?.id && (
                      <Badge variant="info">Current account</Badge>
                    )}
                  </div>
                  <p className="text-sm text-ink-muted">{profile.email}</p>
                  {!profile.is_active && (
                    <p className="mt-1 text-sm text-danger-700">
                      Deactivated
                      {profile.deactivation_reason
                        ? `: ${profile.deactivation_reason}`
                        : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-36">
                    <Select
                      id={`role-${profile.id}`}
                      label="Role"
                      value={profile.role}
                      disabled={
                        profile.id === user?.id || savingId === profile.id
                      }
                      onChange={(event) => {
                        const role = event.target.value as UserRole;
                        if (role === profile.role) return;
                        const roleName =
                          role === "super_admin" ? "super admin" : "admin";
                        setPendingChange({
                          profile,
                          updates: { role },
                          title: `Change ${profile.full_name || "this staff member"}’s role?`,
                          consequence: `This will change ${profile.full_name || "this staff member"}’s access to StaySync as a ${roleName}.`,
                          confirmLabel: "Change role",
                        });
                      }}
                    >
                      <option value="admin">Admin</option>
                      <option value="super_admin">Super admin</option>
                    </Select>
                  </div>
                  {profile.id === user?.id ? (
                    <Link
                      to="/super/account"
                      className={buttonClass("outline", "h-11")}
                    >
                      My account
                    </Link>
                  ) : (
                    <>
                      {profile.is_active && (
                        <Button
                          className="h-11"
                          variant="outline"
                          disabled={savingId === profile.id}
                          onClick={() => setPasswordTarget(profile)}
                        >
                          Update password
                        </Button>
                      )}
                      <Button
                        className="h-11 w-32"
                        variant={
                          profile.is_active ? "dangerOutline" : "outline"
                        }
                        disabled={savingId === profile.id}
                        loading={savingId === profile.id}
                        onClick={() =>
                          setPendingChange({
                            profile,
                            updates: { is_active: !profile.is_active },
                            title: profile.is_active
                              ? `Deactivate ${profile.full_name || "this staff account"}?`
                              : `Reactivate ${profile.full_name || "this staff account"}?`,
                            consequence: profile.is_active
                              ? "This will prevent this account from accessing StaySync."
                              : "This will restore this account’s access to StaySync.",
                            confirmLabel: profile.is_active
                              ? "Deactivate account"
                              : "Reactivate account",
                          })
                        }
                      >
                        {profile.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
    );

  return (
    <section className="space-y-6">
      <PageHeader
        title="Accounts"
        actions={
          <>
            <Button
              aria-expanded={adding}
              onClick={() => {
                setAdding((open) => {
                  if (open) setShowTemporaryPassword(false);
                  return !open;
                });
              }}
            >
              {adding ? "Close form" : "Add admin"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void loadStaff()}
              loading={loading}
            >
              Refresh
            </Button>
          </>
        }
      />
      {error && (
        <p
          role="alert"
          className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800"
        >
          {error}
        </p>
      )}
      {adding && (
        <Card>
          <form
            onSubmit={(event) => void createStaff(event)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <h2 className="font-heading text-lg text-brand-dark">
                Create admin account
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                A temporary password is required. Share it with the new staff
                member privately.
              </p>
            </div>
            <Input
              id="staff-name"
              label="Full name"
              autoComplete="name"
              required
              minLength={2}
              value={newStaff.fullName}
              onChange={(event) =>
                setNewStaff({
                  ...newStaff,
                  fullName: event.target.value,
                })
              }
            />
            <Input
              id="staff-email"
              label="Email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={newStaff.email}
              onChange={(event) =>
                setNewStaff({
                  ...newStaff,
                  email: event.target.value,
                })
              }
            />
            <Input
              id="staff-temporary-password"
              label="Temporary password"
              type={showTemporaryPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
              trailing={
                <PasswordToggle
                  label="temporary password"
                  visible={showTemporaryPassword}
                  onToggle={() => setShowTemporaryPassword((value) => !value)}
                />
              }
              value={newStaff.temporaryPassword}
              onChange={(event) =>
                setNewStaff({
                  ...newStaff,
                  temporaryPassword: event.target.value,
                })
              }
            />
            <div className="sm:col-span-2">
              <Button type="submit" loading={creating}>
                Create admin
              </Button>
            </div>
          </form>
        </Card>
      )}
      <Tabs
        label="Staff accounts"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: "admins",
            label: `Admins (${admins.length})`,
            content: accountList(
              admins,
              "No admin accounts yet.",
              "Admin accounts",
            ),
          },
          {
            id: "guests",
            label: `Guests (${guestCount})`,
            content: (
              <GuestList
                guests={guests}
                loading={loading}
                error={error && !staff.length ? error : ""}
                onRetry={() => void loadStaff()}
                onGuestChange={(guestId, updates) =>
                  setStaff((current) =>
                    current.map((row) =>
                      row.id === guestId ? { ...row, ...updates } : row,
                    ),
                  )
                }
                deletionRequests={deletionRequests}
                onDeletionHandled={(guestId) =>
                  setDeletionRequests((current) =>
                    current.filter((item) => item.guest_id !== guestId),
                  )
                }
              />
            ),
          },
        ]}
      />
      <ConfirmDialog
        open={Boolean(pendingChange)}
        onClose={() => {
          if (!savingId) closePendingChange();
        }}
        onConfirm={() => void confirmChange()}
        loading={Boolean(savingId)}
        confirmDisabled={deactivating && reason.trim().length < 3}
        title={pendingChange?.title ?? "Confirm staff change"}
        consequence={pendingChange?.consequence ?? ""}
        confirmLabel={pendingChange?.confirmLabel ?? "Confirm"}
        tone={pendingChange?.updates.is_active === false ? "danger" : "primary"}
      >
        {deactivating && (
          <Textarea
            id="deactivate-account-reason"
            label="Reason for deactivating"
            hint="The account holder sees this reason when they try to sign in. It is also saved to the audit log."
            required
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(passwordTarget)}
        onClose={() => {
          if (!updatingPassword) closePasswordDialog();
        }}
        onConfirm={() => void updatePassword()}
        loading={updatingPassword}
        confirmDisabled={newPassword.length < PASSWORD_MIN_LENGTH}
        title={`Update ${passwordTarget?.full_name || "this staff member"}’s password?`}
        consequence="They will sign in with this new password. Share it with them privately."
        confirmLabel="Update password"
      >
        <Input
          id="staff-new-password"
          label="New password"
          type={showNewPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={128}
          hint={`Use at least ${PASSWORD_MIN_LENGTH} characters.`}
          trailing={
            <PasswordToggle
              label="new password"
              visible={showNewPassword}
              onToggle={() => setShowNewPassword((value) => !value)}
            />
          }
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
      </ConfirmDialog>
    </section>
  );
}
