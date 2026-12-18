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
import { Notifications } from "./pages/business-user/Notifications";
import { Messages } from "./pages/Messages";
import { PmBaDashboard } from "./pages/pm-ba/Dashboard";
import { ChecklistReview } from "./pages/pm-ba/ChecklistReview";
import { SignoffReview as PmBaSignoffReview } from "./pages/pm-ba/SignoffReview";
import { BusinessOwnerDashboard } from "./pages/business-owner/Dashboard";
import { SignoffsList } from "./pages/business-owner/SignoffsList";
import { SignoffReview as BusinessOwnerSignoffReview } from "./pages/business-owner/SignoffReview";
import { AdminDashboard } from "./pages/admin/Dashboard";
import { UserManagement } from "./pages/admin/UserManagement";
import { AuditLog } from "./pages/admin/AuditLog";
import { Integrations } from "./pages/admin/Integrations";
import { ChecklistsList } from "./pages/pm-ba/ChecklistsList";
import { ProgressMonitoring } from "./pages/pm-ba/ProgressMonitoring";
import { SignoffsTracking } from "./pages/pm-ba/SignoffsTracking";
import { ProjectsList } from "./pages/projects/ProjectsList";
import { ProjectDetail } from "./pages/projects/ProjectDetail";
import { Profile } from "./pages/Profile";
import { PublicLayout } from "./components/landing/PublicLayout";
import { LandingPage } from "./pages/LandingPage";
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HowItWorksPage,
  IntegrationsPage,
  RolesPage,
} from "./pages/PublicPages";

function RootEntry() {
  const { firebaseUser, loading } = useAuth();
  if (loading) {
    return (
      <PublicLayout>
        <LandingPage />
      </PublicLayout>
    );
  }
  if (firebaseUser) {
    return (
      <ProtectedRoute>
        <RoleBasedHome />
      </ProtectedRoute>
    );
  }
  return (
    <PublicLayout>
      <LandingPage />
    </PublicLayout>
  );
}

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
          {/* ── Public landing & auth routes (no sidebar) ── */}
          <Route path="/" element={<RootEntry />} />
          <Route element={<PublicLayout />}>
            <Route path="/home" element={<LandingPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/roles" element={<RolesPage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/integrations" element={<IntegrationsPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
          </Route>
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
            {/* Role-based redirect */}
            <Route path="/dashboard" element={<RoleBasedHome />} />
            <Route path="/unauthorized" element={<Unauthorized />} />

            {/* Projects & notifications — every role; membership is enforced by the API */}
            <Route path="/projects" element={<ProjectsList />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/profile" element={<Profile />} />

            {/* Role dashboards. Allowed roles mirror the backend's: a page is only open to a role
                whose API calls will succeed. Wrong-role visits are resolved in lib/access.ts. */}
            <Route
              path="/dashboard/business-user"
              element={
                <ProtectedRoute allowedRoles={["business_user"]}>
                  <BusinessUserDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/business-user/notifications"
              element={
                <ProtectedRoute allowedRoles={["business_user"]}>
                  <Notifications />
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
              path="/dashboard/pm-ba/checklists"
              element={
                <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                  <ChecklistsList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/pm-ba/progress"
              element={
                <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                  <ProgressMonitoring />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/pm-ba/signoffs"
              element={
                <ProtectedRoute allowedRoles={["pm_ba", "admin"]}>
                  <SignoffsTracking />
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
              path="/dashboard/business-owner/signoffs"
              element={
                <ProtectedRoute allowedRoles={["business_owner", "admin"]}>
                  <SignoffsList />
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
            <Route
              path="/dashboard/admin/users"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <UserManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin/audit-log"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AuditLog />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard/admin/integrations"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <Integrations />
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
