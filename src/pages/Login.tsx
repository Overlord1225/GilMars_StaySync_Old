import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { PasswordToggle } from "@/components/ui/PasswordToggle";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/features/auth/useAuth";
import { roleRedirect } from "@/features/auth/roleRedirect";
import {
  AccountDeactivatedError,
  deactivatedMessage,
} from "@/features/auth/profileAccess";
import { loginSchema, type LoginValues } from "@/features/auth/authSchemas";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleIcon } from "@/components/auth/GoogleIcon";
import { dateParam } from "@/lib/dates";
import { formatStayDate } from "@/lib/format";

/** Reminds a guest who came from the booking box what they were doing. */
function stayRequestNote(path?: string, search?: string) {
  if (!path?.startsWith("/reservations/request/")) return undefined;
  const query = new URLSearchParams(search);
  const checkIn = dateParam(query.get("check_in"));
  const checkOut = dateParam(query.get("check_out"));
  const dates =
    query.get("type") === "day_tour" && checkIn
      ? ` for a day tour on ${formatStayDate(checkIn)}`
      : checkIn && checkOut
        ? ` for ${formatStayDate(checkIn)} to ${formatStayDate(checkOut)}`
        : "";
  return `Sign in to send your stay request${dates}. Your chosen dates are kept.`;
}

// Keep the query (e.g. chosen dates) only when the role may open the page as-is.
function destinationFor(
  role: Parameters<typeof roleRedirect>[0],
  path?: string,
  search?: string,
) {
  const target = roleRedirect(role, path);
  return target === path && search ? `${target}${search}` : target;
}

export default function Login() {
  const { signIn, signInWithOAuth, loading, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const message = (location.state as { message?: string } | null)?.message;
  const from = (
    location.state as { from?: { pathname?: string; search?: string } } | null
  )?.from;
  const requestedPath = from?.pathname;
  const requestedSearch = from?.search;
  const [showPassword, setShowPassword] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    mode: "onBlur",
  });

  useEffect(() => {
    if (!loading && user?.is_active && user.role) {
      navigate(destinationFor(user.role, requestedPath, requestedSearch), {
        replace: true,
      });
    }
  }, [loading, user, requestedPath, requestedSearch, navigate]);

  async function continueWithGoogle() {
    setGoogleBusy(true);
    try {
      await signInWithOAuth(
        "google",
        requestedPath ? `${requestedPath}${requestedSearch ?? ""}` : undefined,
      );
    } catch {
      setError("root", {
        message:
          "We were unable to start Google sign-in right now. Please try again.",
      });
      setGoogleBusy(false);
    }
  }

  async function onSubmit(values: LoginValues) {
    try {
      const role = await signIn(values.email, values.password);
      navigate(destinationFor(role, requestedPath, requestedSearch), {
        replace: true,
      });
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "";
      const message =
        error instanceof AccountDeactivatedError
          ? deactivatedMessage(error.reason)
          : /invalid login credentials|invalid email or password/i.test(
                rawMessage,
              )
            ? "Email or password is incorrect."
            : /inactive|profile|provisioned/i.test(rawMessage)
              ? "We were unable to open your account profile. Please contact the GilMars team for help."
              : "We were unable to sign you in right now. Check your details and try again.";
      setError("root", { message });
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      description={stayRequestNote(requestedPath, requestedSearch)}
    >
      {message && (
        <p
          role="status"
          className="mb-4 rounded-control border border-success-200 bg-success-50 p-3 text-sm text-success-700"
        >
          {message}
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Input
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register("email")}
        />
        <div className="space-y-1">
          <Input
            id="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            error={errors.password?.message}
            trailing={
              <PasswordToggle
                visible={showPassword}
                onToggle={() => setShowPassword((visible) => !visible)}
              />
            }
            {...register("password")}
          />
        </div>
        {errors.root?.message && (
          <p
            role="alert"
            className="rounded-control border border-danger-200 bg-danger-50 px-3 py-2 text-sm text-danger-700"
          >
            {errors.root.message}
          </p>
        )}
        <Button type="submit" className="w-full" loading={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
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
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <Link
          to="/forgot-password"
          className="inline-flex min-h-11 items-center font-medium text-brand transition-colors duration-ui ease-ui hover:text-brand-hover hover:underline"
        >
          Forgot password?
        </Link>
        <Link
          to="/register"
          state={from ? { from } : undefined}
          className="inline-flex min-h-11 items-center font-medium text-brand transition-colors duration-ui ease-ui hover:text-brand-hover hover:underline"
        >
          Create account
        </Link>
      </div>
    </AuthShell>
  );
}
