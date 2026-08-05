import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface RequireRoleProps {
  children: React.ReactNode;
  roles: Array<"business_user" | "pm_ba" | "business_owner" | "admin">;
}

/**
 * RequireRole Component
 * 
 * More ergonomic wrapper for role-based protection.
 * Redirects unauthenticated users to /login and wrong-role users to /unauthorized.
 * 
 * Usage:
 * <RequireRole roles={['pm_ba', 'admin']}>
 *   <PmBaDashboard />
 * </RequireRole>
 */
export function RequireRole({ children, roles }: RequireRoleProps) {
  const { firebaseUser, profile, loading, error, signOut } = useAuth();

  // Show loading state while checking auth
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Loading...</p>
      </div>
    );
  }

  // Not authenticated - redirect to login
  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  // Backend sync/fetch error - show error screen
  if (error) {
    return (
      <div className="dashboard">
        <div className="dashboard-content" style={{ textAlign: "center", marginTop: 40 }}>
          <h2 style={{ color: "var(--danger)" }}>Account Setup Failed</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: 20 }}>{error}</p>
          <button className="btn btn-outline" onClick={signOut}>
            Sign Out & Try Again
          </button>
        </div>
      </div>
    );
  }

  // Authenticated but no backend profile yet (still syncing)
  if (!profile) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Setting up your account...</p>
      </div>
    );
  }

  // Check if user has required role
  if (!roles.includes(profile.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  // User is authenticated and has required role
  return <>{children}</>;
}
