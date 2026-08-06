import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { RoleBasedHome } from "./components/RoleBasedHome";
import { DashboardLayout } from "./components/DashboardLayout";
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

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { firebaseUser, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (firebaseUser) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function FullPageSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* ── Public auth routes (no sidebar) ── */}
          <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
          <Route path="/signup" element={<PublicOnlyRoute><Signup /></PublicOnlyRoute>} />
          <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPassword /></PublicOnlyRoute>} />

          {/* ── Protected routes inside DashboardLayout ── */}
          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            {/* Role-based redirect from root */}
            <Route index element={<RoleBasedHome />} />
            <Route path="/" element={<RoleBasedHome />} />
            <Route path="/unauthorized" element={<Unauthorized />} />

            {/* Role dashboards */}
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

            {/* Detail pages */}
            <Route
              path="/checklist/:id/review"
              element={
                <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                  <ChecklistReview />
                </ProtectedRoute>
              }
            />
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
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
