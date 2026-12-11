import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PasswordToggle } from "@/components/ui/PasswordToggle";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/features/auth/useAuth";
import {
  registerSchema,
  type RegisterValues,
} from "@/features/auth/authSchemas";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleIcon } from "@/components/auth/GoogleIcon";

export default function Register() {
  const { signUp, signInWithOAuth } = useAuth();
  const navigate = useNavigate();
  const from = (
    useLocation().state as {
      from?: { pathname?: string; search?: string };
    } | null
  )?.from;
  const [submitError, setSubmitError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: "onBlur",
  });

  async function continueWithGoogle() {
    setSubmitError("");
    setGoogleBusy(true);
    try {
      await signInWithOAuth(
        "google",
        from?.pathname ? `${from.pathname}${from.search ?? ""}` : undefined,
      );
    } catch {
      setSubmitError(
        "We were unable to start Google sign-in right now. Please try again.",
      );
      setGoogleBusy(false);
    }
  }

  async function onSubmit(values: RegisterValues) {
    setSubmitError("");
    try {
      const { confirmationRequired } = await signUp(values);
      navigate("/login", {
        state: {
          from,
          message: confirmationRequired
            ? "Account created. Check your email to confirm it, then sign in."
            : "Account created successfully. Please sign in.",
        },
      });
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "";
      setSubmitError(
        /already registered|already exists|user exists/i.test(rawMessage)
          ? "An account with this email already exists. Sign in or reset your password instead."
          : "We were unable to create your account right now. Check your details and try again.",
      );
    }
  }

  return (
    <AuthShell title="Create your guest account">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          id="fullName"
          label="Full name"
          autoComplete="name"
          required
          error={errors.fullName?.message}
          {...register("fullName")}
        />
        <Input
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          error={errors.email?.message}
          {...register("email")}
        />
        <div>
          <Input
            id="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            hint="Use at least 11 characters."
            error={errors.password?.message}
            trailing={
              <PasswordToggle
                label="password"
                visible={showPassword}
                onToggle={() => setShowPassword((value) => !value)}
              />
            }
            {...register("password")}
          />
        </div>
        <div>
          <Input
            id="confirmPassword"
            label="Confirm password"
            type={showConfirmPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            error={errors.confirmPassword?.message}
            trailing={
              <PasswordToggle
                label="confirm password"
                visible={showConfirmPassword}
                onToggle={() => setShowConfirmPassword((value) => !value)}
              />
            }
            {...register("confirmPassword")}
          />
        </div>
        {submitError && (
          <p
            role="alert"
            className="rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700"
          >
            {submitError}
          </p>
        )}
        <Button type="submit" className="w-full" loading={isSubmitting}>
          Create account
        </Button>
      </form>
      <div className="mt-5 flex items-center gap-3 text-xs text-ink-muted before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">
        or
      </div>
      <Button
        type="button"
        variant="outline"
        className="w-full"
        loading={googleBusy}
        disabled={isSubmitting}
        onClick={() => void continueWithGoogle()}
      >
        <GoogleIcon />
        Continue with Google
      </Button>
      <p className="mt-5 text-center text-sm text-ink-muted">
        Already registered?{" "}
        <Link
          to="/login"
          state={from ? { from } : undefined}
          className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-2 hover:no-underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
