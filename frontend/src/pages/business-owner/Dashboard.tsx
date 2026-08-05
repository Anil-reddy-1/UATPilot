import { useState, useEffect } from "react";
import { Navbar } from "../../components/Navbar";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";

interface Checklist {
  id: string;
  releaseName: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
}

interface Progress {
  pending: number;
  in_progress: number;
  completed: number;
  blocked: number;
  issue_raised: number;
  total: number;
  percentComplete: number;
}

interface ChecklistProgress {
  checklist: Checklist;
  progress: Progress;
}

export function BusinessOwnerDashboard() {
  const { profile } = useAuth();
  const [checklists, setChecklists] = useState<ChecklistProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchActiveChecklists();
  }, []);

  const fetchActiveChecklists = async () => {
    try {
      setLoading(true);
      // Fetch active checklists
      const checklistsResponse = await api.getBrds({ status: "processed", limit: 50 });
      
      // For each BRD, try to fetch its checklist and progress
      // Note: This is a simplified approach. In production, you'd have a dedicated endpoint
      // like /api/v1/checklists?status=active with embedded progress
      
      // For now, showing placeholder
      setChecklists([]);
      setError("Full integration pending. Showing placeholder for read-only progress view.");
    } catch (error: any) {
      setError(error.message || "Failed to load checklists");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "active":
        return "badge-success";
      case "draft":
        return "badge-default";
      case "archived":
        return "badge-secondary";
      default:
        return "badge-default";
    }
  };

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <h1>Business Owner Dashboard</h1>
          <p>Welcome back, {profile?.displayName || profile?.email}. Oversee UAT progress and readiness.</p>
        </div>

        {error && (
          <div className="alert alert-info" style={{ marginBottom: 24 }}>
            {error}
          </div>
        )}

        <div className="card">
          <h2 style={{ marginBottom: 16 }}>Active Checklists - Progress Overview</h2>
          <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 24 }}>
            Read-only view of UAT progress across all active releases. No edit controls - your role is sign-off and approval.
          </p>

          {loading ? (
            <div style={{ textAlign: "center", padding: 60 }}>
              <div className="spinner" />
              <p style={{ marginTop: 16 }}>Loading progress data...</p>
            </div>
          ) : checklists.length === 0 ? (
            <div style={{ textAlign: "center", padding: 60 }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
              <p style={{ color: "var(--text-secondary)", marginBottom: 8 }}>
                No active UAT checklists at this time.
              </p>
              <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                Progress tracking will appear here once PM/BA finalizes checklists.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {checklists.map((item) => (
                <div
                  key={item.checklist.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    padding: 20,
                    background: "var(--bg-card)",
                  }}
                >
                  {/* Checklist Header */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <div>
                      <h3 style={{ margin: 0, marginBottom: 4 }}>{item.checklist.releaseName}</h3>
                      <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                        Created {new Date(item.checklist.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <span className={`badge ${getStatusBadgeClass(item.checklist.status)}`}>
                      {item.checklist.status}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>Completion Progress</span>
                      <span style={{ fontSize: 16, fontWeight: 600, color: "var(--primary)" }}>
                        {item.progress.percentComplete}%
                      </span>
                    </div>
                    <div style={{ 
                      width: "100%", 
                      height: 14, 
                      background: "var(--border)", 
                      borderRadius: 7, 
                      overflow: "hidden" 
                    }}>
                      <div style={{ 
                        width: `${item.progress.percentComplete}%`, 
                        height: "100%", 
                        background: item.progress.percentComplete === 100 
                          ? "var(--success)" 
                          : "linear-gradient(90deg, var(--info) 0%, var(--primary) 100%)",
                        transition: "width 0.3s ease",
                      }} />
                    </div>
                  </div>

                  {/* Status Grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 12 }}>
                    <div style={{ textAlign: "center", padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                      <div style={{ fontSize: 20, fontWeight: 600, color: "var(--success)" }}>{item.progress.completed}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>Completed</div>
                    </div>
                    <div style={{ textAlign: "center", padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                      <div style={{ fontSize: 20, fontWeight: 600, color: "var(--info)" }}>{item.progress.in_progress}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>In Progress</div>
                    </div>
                    <div style={{ textAlign: "center", padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                      <div style={{ fontSize: 20, fontWeight: 600 }}>{item.progress.pending}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>Pending</div>
                    </div>
                    <div style={{ textAlign: "center", padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                      <div style={{ fontSize: 20, fontWeight: 600, color: "var(--warning)" }}>{item.progress.blocked}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>Blocked</div>
                    </div>
                    <div style={{ textAlign: "center", padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                      <div style={{ fontSize: 20, fontWeight: 600, color: "var(--danger)" }}>{item.progress.issue_raised}</div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 4 }}>Issues</div>
                    </div>
                  </div>

                  {/* Summary */}
                  <div style={{ marginTop: 16, padding: 12, background: "var(--bg)", borderRadius: "var(--radius)", fontSize: 13 }}>
                    <strong>{item.progress.completed}</strong> of <strong>{item.progress.total}</strong> items completed
                    {item.progress.blocked > 0 && (
                      <span style={{ color: "var(--warning)", marginLeft: 12 }}>
                        • {item.progress.blocked} blocked {item.progress.blocked === 1 ? "item" : "items"} need attention
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Info Card */}
        <div className="card" style={{ marginTop: 24, background: "var(--bg)" }}>
          <h4 style={{ marginBottom: 8 }}>👁️ Read-Only View</h4>
          <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>
            As a Business Owner, you have visibility into UAT progress but cannot modify checklist items. 
            Your role focuses on final sign-off and approval decisions once testing is complete.
          </p>
        </div>
      </div>
    </div>
  );
}
