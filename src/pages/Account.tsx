import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { PageHeader } from "@/components/ui/PageHeader";
import { PasswordToggle } from "@/components/ui/PasswordToggle";
import { useToast } from "@/components/ui/useToast";
import { useAuth } from "@/features/auth/useAuth";
import {
  PASSWORD_MIN_LENGTH,
  passwordField,
} from "@/features/auth/authSchemas";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Textarea } from "@/components/ui/Textarea";
import {
  clearDeletionRequest,
  getDeletionRequests,
  requestAccountDeletion,
} from "@/lib/db";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name."),
});
type FormValues = z.infer<typeof schema>;

const passwordSchema = z
  .object({ password: passwordField, confirmPassword: z.string() })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });
type PasswordValues = z.infer<typeof passwordSchema>;

export default function Account() {
  const { profile, updateProfile, updatePassword, sendPasswordReset } =
    useAuth();
  const { showToast } = useToast();
  const [resetBusy, setResetBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function emailResetLink() {
    if (!profile?.email) return;
    setResetBusy(true);
    try {
      await sendPasswordReset(profile.email);
      showToast("Check your email for a password reset link.", "success");
    } catch {
      showToast(
        "We were unable to send the reset link. Please try again.",
        "error",
      );
    } finally {
      setResetBusy(false);
    }
  }
  const [deletionRequested, setDeletionRequested] = useState<boolean | null>(
    null,
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const isGuest = profile?.role === "guest";
  useEffect(() => {
    if (!isGuest) return;
    let active = true;
    getDeletionRequests()
      .then((rows) => {
        if (active) setDeletionRequested(rows.length > 0);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isGuest]);

  async function toggleDeletionRequest() {
    if (!profile) return;
    setDeleteBusy(true);
    try {
      if (deletionRequested) await clearDeletionRequest(profile.id);
      else await requestAccountDeletion(deleteReason);
      setDeletionRequested(!deletionRequested);
      setDeleteOpen(false);
      setDeleteReason("");
      showToast(
        deletionRequested
          ? "Your deletion request was withdrawn."
          : "Your deletion request was sent to GilMars staff.",
        "success",
      );
    } catch {
      showToast(
        "We were unable to update your request. Please try again.",
        "error",
      );
    } finally {
      setDeleteBusy(false);
    }
  }
  const {
    register: registerPassword,
    handleSubmit: handlePassword,
    reset: resetPasswordForm,
    setError: setPasswordError,
    formState: {
      errors: passwordErrors,
      isSubmitting: passwordSubmitting,
      isDirty: passwordDirty,
    },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    mode: "onBlur",
    // Defaults let isDirty tell an empty form from a filled one.
    defaultValues: { password: "", confirmPassword: "" },
  });
  async function onPasswordSubmit({ password }: PasswordValues) {
    try {
      await updatePassword(password);
      resetPasswordForm();
      showToast("Your password was changed.", "success");
    } catch {
      setPasswordError("root", {
        message: "We were unable to change your password. Please try again.",
      });
    }
  }
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), mode: "onBlur" });
  useEffect(() => {
    if (profile) reset({ full_name: profile.full_name ?? "" });
  }, [profile, reset]);
  const { dialog: unsavedDialog } = useUnsavedChangesGuard(
    isDirty,
    "You have unsaved profile changes. Leave this page and discard them?",
  );

  async function onSubmit(values: FormValues) {
    try {
      await updateProfile(values);
      reset(values);
      showToast("Your profile was saved.", "success");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to save your profile. Please try again.";
      setError("root", { message });
      showToast("Your profile was not saved. Please try again.", "error");
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Account profile" />
      <Card
        as="section"
        aria-labelledby="profile-heading"
        className="p-5 sm:p-7"
      >
        <h2
          id="profile-heading"
          className="font-heading text-xl text-brand-dark"
        >
          Your details
        </h2>
        {profile?.email && (
          <dl className="mt-3 text-sm">
            <dt className="text-ink-muted">Email</dt>
            <dd className="mt-0.5 break-all font-medium text-ink">
              {profile.email}
            </dd>
          </dl>
        )}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="mt-5 space-y-5"
          noValidate
        >
          <Input
            id="full_name"
            label="Full name"
            autoComplete="name"
            required
            error={errors.full_name?.message}
            {...register("full_name")}
          />
          {errors.root?.message && (
            <p
              role="alert"
              className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
            >
              {errors.root.message}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={isSubmitting || !isDirty}
            >
              Save profile
            </Button>
            {isDirty && (
              <Button
                type="button"
                variant="outline"
                onClick={() => reset({ full_name: profile?.full_name ?? "" })}
              >
                Discard changes
              </Button>
            )}
          </div>
        </form>
      </Card>
      <Card
        as="section"
        aria-labelledby="password-heading"
        className="p-5 sm:p-7"
      >
        <h2
          id="password-heading"
          className="font-heading text-xl text-brand-dark"
        >
          Password
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Choose a new password of at least {PASSWORD_MIN_LENGTH} characters.
        </p>
        <form
          onSubmit={handlePassword(onPasswordSubmit)}
          className="mt-4 space-y-4"
          noValidate
        >
          <Input
            id="new_password"
            label="New password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            error={passwordErrors.password?.message}
            trailing={
              <PasswordToggle
                label="new password"
                visible={showPassword}
                onToggle={() => setShowPassword((value) => !value)}
              />
            }
            {...registerPassword("password")}
          />
          <Input
            id="confirm_password"
            label="Confirm new password"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            error={passwordErrors.confirmPassword?.message}
            trailing={
              <PasswordToggle
                label="confirm new password"
                visible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((value) => !value)}
              />
            }
            {...registerPassword("confirmPassword")}
          />
          {passwordErrors.root?.message && (
            <p
              role="alert"
              className="rounded-control border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
            >
              {passwordErrors.root.message}
            </p>
          )}
          <Button
            type="submit"
            loading={passwordSubmitting}
            disabled={passwordSubmitting || !passwordDirty}
          >
            Change password
          </Button>
        </form>
        {/* Staff passwords are set by the super admin; only guests get an emailed link. */}
        {isGuest && (
          <p className="mt-3 text-sm text-ink-muted">
            Forgot your password?{" "}
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-brand underline disabled:opacity-60"
              disabled={resetBusy}
              onClick={() => void emailResetLink()}
            >
              Send a reset link
            </button>
          </p>
        )}
      </Card>
      {isGuest && deletionRequested !== null && (
        <Card
          as="section"
          aria-labelledby="delete-heading"
          className="p-5 sm:p-7"
        >
          <h2
            id="delete-heading"
            className="font-heading text-xl text-brand-dark"
          >
            Delete my account
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {deletionRequested
              ? "Your request is awaiting review by GilMars staff. Your account remains active until it is processed."
              : "Ask GilMars staff to delete your account. Staff review each request, and some booking records may need to be kept."}
          </p>
          <Button
            // Outlined, not filled: this should not be the loudest control here.
            className={`mt-4 ${deletionRequested ? "" : "text-danger-700!"}`}
            variant="outline"
            onClick={() =>
              deletionRequested
                ? void toggleDeletionRequest()
                : setDeleteOpen(true)
            }
            loading={deleteBusy && Boolean(deletionRequested)}
          >
            {deletionRequested
              ? "Withdraw request"
              : "Request account deletion"}
          </Button>
        </Card>
      )}
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void toggleDeletionRequest()}
        loading={deleteBusy}
        title="Ask to delete your account?"
        consequence="Staff will review your request. No data is deleted until it is processed."
        confirmLabel="Send request"
        cancelLabel="Keep my account"
      >
        <Textarea
          id="delete-reason"
          label="Reason (optional)"
          maxLength={500}
          value={deleteReason}
          onChange={(event) => setDeleteReason(event.target.value)}
        />
      </ConfirmDialog>
      {unsavedDialog}
    </div>
  );
}
