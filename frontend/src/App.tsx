import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { RoleBasedHome } from "./components/RoleBasedHome";
import { Login } from "./pages/Login";
import { Signup } from "./pages/Signup";
import { ForgotPassword } from "./pages/ForgotPassword";
import { Unauthorized } from "./pages/Unauthorized";
import { BusinessUserDashboard } from "./pages/business-user/Dashboard";
import { PmBaDashboard } from "./pages/pm-ba/Dashboard";
import { ChecklistReview } from "./pages/pm-ba/ChecklistReview";
import { SignoffReview as PmBaSignoffReview } from "./pages/pm-ba/SignoffReview";
import { BusinessOwnerDashboard } from "./pages/business-owner/Dashboard";
import { SignoffReview as BusinessOwnerSignoffReview } from "./pages/business-owner/SignoffReview";
import { AdminDashboard } from "./pages/admin/Dashboard";

/**
 * Redirects authenticated users away from auth pages (login/signup) to home.
 */
function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { firebaseUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        Loading...
      </div>
    );
  }

  if (firebaseUser) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public auth routes */}
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <Login />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/signup"
            element={
              <PublicOnlyRoute>
                <Signup />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/forgot-password"
            element={
              <PublicOnlyRoute>
                <ForgotPassword />
              </PublicOnlyRoute>
            }
          />

          {/* Protected: role-based redirect from root */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <RoleBasedHome />
              </ProtectedRoute>
            }
          />
          <Route
            path="/unauthorized"
            element={
              <ProtectedRoute>
                <Unauthorized />
              </ProtectedRoute>
            }
          />

          {/* Dashboard routes — one per role */}
          <Route
            path="/dashboard/business-user"
            element={
              <ProtectedRoute allowedRoles={["business_user"]}>
                <BusinessUserDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/pm-ba"
            element={
              <ProtectedRoute allowedRoles={["pm_ba"]}>
                <PmBaDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/business-owner"
            element={
              <ProtectedRoute allowedRoles={["business_owner"]}>
                <BusinessOwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute allowedRoles={["admin"]}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Checklist review route */}
          <Route
            path="/checklist/:id/review"
            element={
              <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                <ChecklistReview />
              </ProtectedRoute>
            }
          />

          {/* Sign-off review routes (FR-009, FR-010) */}
          <Route
            path="/dashboard/pm-ba/signoff/:id"
            element={
              <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                <PmBaSignoffReview />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/business-owner/signoff/:id"
            element={
              <ProtectedRoute allowedRoles={["business_owner", "admin"]}>
                <BusinessOwnerSignoffReview />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
