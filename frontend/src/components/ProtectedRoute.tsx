import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { equivalentPathForRole } from "../lib/access";
import { Unauthorized } from "../pages/Unauthorized";

interface ProtectedRouteProps {
  children?: React.ReactNode;
  allowedRoles?: string[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { firebaseUser, profile, loading, error, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) return <Navigate to="/login" replace />;

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center space-y-4 p-8 max-w-sm">
          <div className="text-4xl">⚠️</div>
          <h2 className="text-lg font-semibold text-destructive">Account Setup Failed</h2>
          <p className="text-sm text-muted-foreground">{error}</p>
          <button
            className="text-sm underline text-muted-foreground hover:text-foreground"
            onClick={signOut}
          >
            Sign out &amp; try again
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Setting up your account…</p>
        </div>
      </div>
    );
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(profile.role)) {
    // Send the user to the same page for their own role when there is one (e.g. a sign-off link
    // emailed to a PM that points at the business-owner view); otherwise explain, in place.
    const target = equivalentPathForRole(location.pathname, profile.role);
    if (target && target !== location.pathname + location.search) return <Navigate to={target} replace />;
    return <Unauthorized />;
  }

  // Render children (page) or Outlet (layout route)
  return children ? <>{children}</> : <Outlet />;
}
