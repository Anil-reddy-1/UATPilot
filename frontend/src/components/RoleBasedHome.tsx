import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

/**
 * Redirects to the appropriate dashboard route based on the user's role.
 */
export function RoleBasedHome() {
  const { profile } = useAuth();

  switch (profile?.role) {
    case "admin":
      return <Navigate to="/dashboard/admin" replace />;
    case "pm_ba":
      return <Navigate to="/dashboard/pm-ba" replace />;
    case "business_owner":
      return <Navigate to="/dashboard/business-owner" replace />;
    case "business_user":
    default:
      return <Navigate to="/dashboard/business-user" replace />;
  }
}
