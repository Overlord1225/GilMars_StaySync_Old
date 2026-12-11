import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./useAuth";
import {
  canAccessRole,
  roleHome,
  roleRedirect,
  type ProtectedRole,
} from "./roleRedirect";

export function AuthLoading() {
  return (
    // Not <main>: on sign-up pages this renders inside a layout's own <main>.
    <div
      role="status"
      className="flex min-h-screen items-center justify-center bg-paper px-4"
      aria-busy="true"
    >
      <div
        className="w-full max-w-md space-y-4 rounded-panel border border-rule bg-surface p-8 shadow-soft"
        aria-hidden="true"
      >
        <div className="h-6 w-2/3 animate-pulse rounded-control bg-rule" />
        <div className="h-4 w-full animate-pulse rounded-control bg-brand-light" />
        <div className="h-11 w-full animate-pulse rounded-control bg-brand-light" />
      </div>
      <span className="sr-only">Loading your account</span>
    </div>
  );
}

export function ProtectedRoute({
  allowedRoles,
}: {
  allowedRoles: ProtectedRole[];
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthLoading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!user.is_active || !user.role) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          message:
            "Your account is inactive. Contact the GilMars team for help.",
        }}
      />
    );
  }
  if (!canAccessRole(user.role, allowedRoles)) {
    // Maps e.g. /account to the role's own account page instead of its home.
    return <Navigate to={roleRedirect(user.role, location.pathname)} replace />;
  }
  return <Outlet />;
}

// Sign-up style pages make no sense once signed in.
export function GuestOnly() {
  const { user, loading } = useAuth();
  if (loading) return <AuthLoading />;
  if (user?.is_active && user.role) {
    return <Navigate to={roleHome(user.role)} replace />;
  }
  return <Outlet />;
}
