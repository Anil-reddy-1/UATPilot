import { Navbar } from "../../components/Navbar";
import { useAuth } from "../../context/AuthContext";

export function AdminDashboard() {
  const { profile } = useAuth();

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <h1>Admin Dashboard</h1>
          <p>Welcome back, {profile?.displayName || profile?.email}. Full system control at your fingertips.</p>
        </div>
        <div className="placeholder-grid">
          <div className="placeholder-card">
            <div className="icon">👥</div>
            <h3>User Management</h3>
            <p>Manage business users, PMs, BAs, and owners</p>
          </div>
          <div className="placeholder-card">
            <div className="icon">🔐</div>
            <h3>Roles & Permissions</h3>
            <p>Configure role assignments and access control</p>
          </div>
          <div className="placeholder-card">
            <div className="icon">⚙️</div>
            <h3>System Settings</h3>
            <p>Configure integrations, API keys, and notifications</p>
          </div>
          <div className="placeholder-card">
            <div className="icon">📊</div>
            <h3>Platform Analytics</h3>
            <p>View platform-wide usage and UAT metrics</p>
          </div>
          <div className="placeholder-card">
            <div className="icon">🔗</div>
            <h3>Integrations</h3>
            <p>Manage Jira, Gemini, and Brevo connections</p>
          </div>
          <div className="placeholder-card">
            <div className="icon">📜</div>
            <h3>Audit Log</h3>
            <p>Review system activity and change history</p>
          </div>
        </div>
      </div>
    </div>
  );
}
