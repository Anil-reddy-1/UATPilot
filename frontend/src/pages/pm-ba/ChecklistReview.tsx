import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Navbar } from "../../components/Navbar";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";

interface ChecklistItem {
  id: string;
  checklistId: string;
  sourceAcReference: string;
  description: string;
  status: string;
  assignedTo: string | null;
  dueAt: string | null;
  createdAt: string;
  assignee?: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
}

interface Checklist {
  id: string;
  brdId: string;
  releaseName: string;
  generatedByModel: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
  brd?: {
    id: string;
    title: string;
  };
}

interface User {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
}

interface Progress {
  pending: number;
  in_progress: number;
  completed: number;
  blocked: number;
  issue_raised: number;
  total: number;
  percentComplete: number;
  notCompleted?: number; // Calculated client-side
}

export function ChecklistReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [businessUsers, setBusinessUsers] = useState<User[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editSourceRef, setEditSourceRef] = useState("");
  const [editDueAt, setEditDueAt] = useState("");
  
  // Finalizing state
  const [finalizing, setFinalizing] = useState(false);
  
  // Assignment state
  const [assigningId, setAssigningId] = useState<string | null>(null);
  
  // Sign-off generation state
  const [generatingSignoff, setGeneratingSignoff] = useState(false);

  useEffect(() => {
    if (id) {
      fetchChecklist();
      fetchBusinessUsers();
      if (checklist?.status === "active") {
        fetchProgress();
      }
    }
  }, [id, checklist?.status]);

  const fetchChecklist = async () => {
    try {
      setLoading(true);
      const response = await api.getChecklist(id!);
      setChecklist(response.data.checklist);
      setItems(response.data.items);
    } catch (error: any) {
      setError(error.message || "Failed to load checklist");
    } finally {
      setLoading(false);
    }
  };

  const fetchBusinessUsers = async () => {
    try {
      const response = await api.getUsers({ role: "business_user", limit: 100 });
      setBusinessUsers(response.data.users || []);
    } catch (error: any) {
      console.error("Failed to fetch business users:", error);
    }
  };

  const fetchProgress = async () => {
    try {
      const response = await api.getChecklistProgress(id!);
      const progressData = response.data.progress;
      // Calculate notCompleted
      progressData.notCompleted = progressData.total - progressData.completed;
      setProgress(progressData);
    } catch (error: any) {
      console.error("Failed to fetch progress:", error);
    }
  };

  const startEditing = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditDescription(item.description);
    setEditSourceRef(item.sourceAcReference);
    setEditDueAt(item.dueAt || "");
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDescription("");
    setEditSourceRef("");
    setEditDueAt("");
  };

  const saveEdit = async (itemId: string) => {
    try {
      await api.updateChecklistItem(itemId, {
        description: editDescription.trim(),
        sourceAcReference: editSourceRef.trim(),
        dueAt: editDueAt || null,
      });
      
      // Update local state
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { 
                ...item, 
                description: editDescription.trim(), 
                sourceAcReference: editSourceRef.trim(),
                dueAt: editDueAt || null,
              }
            : item
        )
      );
      
      cancelEditing();
    } catch (error: any) {
      alert(`Failed to update item: ${error.message}`);
    }
  };

  const deleteItem = async (itemId: string) => {
    if (!confirm("Are you sure you want to delete this checklist item?")) {
      return;
    }

    try {
      await api.deleteChecklistItem(itemId);
      
      // Update local state
      setItems((prev) => prev.filter((item) => item.id !== itemId));
    } catch (error: any) {
      alert(`Failed to delete item: ${error.message}`);
    }
  };

  const finalizeChecklist = async () => {
    if (!confirm("Finalize this checklist? It will be set to 'active' status and ready for assignment.")) {
      return;
    }

    setFinalizing(true);
    try {
      await api.updateChecklistStatus(checklist!.id, "active");
      
      // Refresh checklist to show updated status
      await fetchChecklist();
    } catch (error: any) {
      alert(`Failed to finalize checklist: ${error.message}`);
    } finally {
      setFinalizing(false);
    }
  };

  const handleAssign = async (itemId: string, userId: string) => {
    setAssigningId(itemId);
    try {
      await api.assignChecklistItem(itemId, userId);
      
      // Update local state
      const assignedUser = businessUsers.find((u) => u.id === userId);
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { 
                ...item, 
                assignedTo: userId,
                assignee: assignedUser ? {
                  id: assignedUser.id,
                  email: assignedUser.email,
                  displayName: assignedUser.displayName,
                } : null,
              }
            : item
        )
      );
      
      // Refresh progress if checklist is active
      if (checklist?.status === "active") {
        fetchProgress();
      }
    } catch (error: any) {
      alert(`Failed to assign item: ${error.message}`);
    } finally {
      setAssigningId(null);
    }
  };

  const handleGenerateSignoff = async () => {
    if (!confirm("Generate AI sign-off summary? This will create a report for business owner approval.")) {
      return;
    }

    setGeneratingSignoff(true);
    try {
      const response = await api.generateSignoff(checklist!.id);
      const signoffId = response.data.id;
      
      alert("Sign-off generated successfully! Redirecting to sign-off review...");
      navigate(`/dashboard/pm-ba/signoff/${signoffId}`);
    } catch (error: any) {
      alert(`Failed to generate sign-off: ${error.message}`);
    } finally {
      setGeneratingSignoff(false);
    }
  };

  // Check if checklist is ready for sign-off (BR-001 validation)
  const canGenerateSignoff = () => {
    if (!progress) return { ready: false, reason: "Loading progress..." };
    
    // All items must be completed
    if (progress.total === 0) {
      return { ready: false, reason: "Checklist has no items" };
    }
    
    if (progress.notCompleted > 0) {
      return {
        ready: false,
        reason: `${progress.notCompleted} item(s) not completed (pending: ${progress.pending}, in_progress: ${progress.in_progress}, blocked: ${progress.blocked}, issue_raised: ${progress.issue_raised})`,
      };
    }
    
    // No open/assigned issues (checked server-side, but we don't have this data here)
    // The backend will enforce this, so we just check completion
    
    return { ready: true, reason: "" };
  };

  const signoffReadiness = canGenerateSignoff();

  if (loading) {
    return (
      <div className="dashboard">
        <Navbar />
        <div className="dashboard-content">
          <div style={{ textAlign: "center", padding: 60 }}>
            <div className="spinner" />
            <p style={{ marginTop: 16 }}>Loading checklist...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard">
        <Navbar />
        <div className="dashboard-content">
          <div className="alert alert-error">{error}</div>
          <button className="btn btn-outline" onClick={() => navigate("/dashboard/pm-ba")}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!checklist) {
    return null;
  }

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <div>
            <h1>{checklist?.status === "draft" ? "Review Generated Checklist" : "Manage Checklist"}</h1>
            <p style={{ color: "var(--text-secondary)", marginTop: 8 }}>
              {checklist?.status === "draft"
                ? "Review and edit checklist items before finalizing. Source references are visible for traceability."
                : "Assign items to business users and track progress."}
            </p>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <button className="btn btn-outline" onClick={() => navigate("/dashboard/pm-ba")}>
              {checklist?.status === "draft" ? "Cancel" : "Back to Dashboard"}
            </button>
            {checklist?.status === "draft" && (
              <button
                className="btn btn-primary"
                onClick={finalizeChecklist}
                disabled={finalizing || items.length === 0}
              >
                {finalizing ? "Finalizing..." : "Finalize Checklist"}
              </button>
            )}
          </div>
        </div>

        {/* Checklist Metadata */}
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 12 }}>Checklist Details</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>BRD Title</div>
              <div style={{ fontWeight: 500 }}>{checklist.brd?.title || "Unknown"}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>Release</div>
              <div style={{ fontWeight: 500 }}>{checklist.releaseName}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>Status</div>
              <div>
                <span className={`badge ${checklist.status === "active" ? "badge-success" : "badge-default"}`}>
                  {checklist.status}
                </span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>Item Count</div>
              <div style={{ fontWeight: 500 }}>{items.length} items</div>
            </div>
          </div>
        </div>

        {/* Progress Stats (only show for active checklists) */}
        {checklist?.status === "active" && progress && (
          <div className="card" style={{ marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ margin: 0 }}>Progress Overview</h3>
              
              {/* Generate Sign-Off Button (FR-009) */}
              <div style={{ position: "relative" }}>
                <button
                  className="btn btn-primary"
                  onClick={handleGenerateSignoff}
                  disabled={!signoffReadiness.ready || generatingSignoff}
                  style={{ opacity: !signoffReadiness.ready ? 0.6 : 1 }}
                  title={signoffReadiness.ready ? "Generate AI sign-off summary" : signoffReadiness.reason}
                >
                  {generatingSignoff ? "Generating..." : "Generate Sign-Off"}
                </button>
                
                {/* Tooltip explaining why button is disabled (BR-001 validation) */}
                {!signoffReadiness.ready && (
                  <div style={{
                    position: "absolute",
                    top: "100%",
                    right: 0,
                    marginTop: 8,
                    padding: "8px 12px",
                    background: "var(--warning)",
                    color: "var(--text)",
                    borderRadius: "var(--radius)",
                    fontSize: 12,
                    maxWidth: 300,
                    boxShadow: "var(--shadow)",
                    zIndex: 10,
                    lineHeight: 1.4,
                  }}>
                    <strong>⚠️ Not Ready:</strong> {signoffReadiness.reason}
                  </div>
                )}
              </div>
            </div>
            
            {/* Progress Bar */}
            <div style={{ marginBottom: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>Completion</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: "var(--primary)" }}>
                  {progress.percentComplete}%
                </span>
              </div>
              <div style={{ 
                width: "100%", 
                height: 12, 
                background: "var(--border)", 
                borderRadius: 6, 
                overflow: "hidden" 
              }}>
                <div style={{ 
                  width: `${progress.percentComplete}%`, 
                  height: "100%", 
                  background: "linear-gradient(90deg, var(--success) 0%, var(--primary) 100%)",
                  transition: "width 0.3s ease",
                }} />
              </div>
            </div>

            {/* Status Counts */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
              <div style={{ padding: 12, background: "var(--bg)", borderRadius: "var(--radius)", textAlign: "center" }}>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{progress.completed}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Completed</div>
              </div>
              <div style={{ padding: 12, background: "var(--bg)", borderRadius: "var(--radius)", textAlign: "center" }}>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{progress.in_progress}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>In Progress</div>
              </div>
              <div style={{ padding: 12, background: "var(--bg)", borderRadius: "var(--radius)", textAlign: "center" }}>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{progress.pending}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Pending</div>
              </div>
              <div style={{ padding: 12, background: "var(--bg)", borderRadius: "var(--radius)", textAlign: "center" }}>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{progress.blocked}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Blocked</div>
              </div>
            </div>
          </div>
        )}

        {/* Checklist Items */}
        <div className="card">
          <h3 style={{ marginBottom: 16 }}>Checklist Items ({items.length})</h3>
          
          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40 }}>
              <p style={{ color: "var(--text-secondary)" }}>
                No items in this checklist. All items may have been deleted.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {items.map((item, index) => (
                <div
                  key={item.id}
                  style={{
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius)",
                    padding: 16,
                    background: editingId === item.id ? "var(--primary-light)" : "var(--bg-card)",
                  }}
                >
                  {editingId === item.id ? (
                    // Edit mode
                    <>
                      <div style={{ marginBottom: 12 }}>
                        <label className="form-label" style={{ marginBottom: 4 }}>
                          Description
                        </label>
                        <textarea
                          className="form-input"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          rows={3}
                          style={{ width: "100%" }}
                        />
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label className="form-label" style={{ marginBottom: 4 }}>
                          Source Reference (required for traceability)
                        </label>
                        <input
                          className="form-input"
                          value={editSourceRef}
                          onChange={(e) => setEditSourceRef(e.target.value)}
                          style={{ width: "100%" }}
                        />
                      </div>
                      <div style={{ marginBottom: 12 }}>
                        <label className="form-label" style={{ marginBottom: 4 }}>
                          Due Date (optional)
                        </label>
                        <input
                          type="datetime-local"
                          className="form-input"
                          value={editDueAt}
                          onChange={(e) => setEditDueAt(e.target.value)}
                          style={{ width: "100%" }}
                        />
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn btn-sm btn-primary" onClick={() => saveEdit(item.id)}>
                          Save
                        </button>
                        <button className="btn btn-sm btn-outline" onClick={cancelEditing}>
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    // View mode
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 12 }}>
                        <div style={{ fontWeight: 600, color: "var(--text-secondary)", fontSize: 12 }}>
                          Item #{index + 1}
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          {checklist?.status === "draft" && (
                            <>
                              <button
                                className="btn btn-sm btn-outline"
                                onClick={() => startEditing(item)}
                              >
                                Edit
                              </button>
                              <button
                                className="btn btn-sm btn-danger"
                                onClick={() => deleteItem(item.id)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      
                      <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 14, lineHeight: 1.6 }}>
                          {item.description}
                        </div>
                      </div>
                      
                      {/* Assignment and Due Date (only for active checklists) */}
                      {checklist?.status === "active" && (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
                          <div>
                            <label className="form-label" style={{ fontSize: 12, marginBottom: 4 }}>
                              Assigned To
                            </label>
                            <select
                              className="form-input"
                              value={item.assignedTo || ""}
                              onChange={(e) => handleAssign(item.id, e.target.value)}
                              disabled={assigningId === item.id}
                              style={{ fontSize: 13 }}
                            >
                              <option value="">— Not Assigned —</option>
                              {businessUsers.map((user) => (
                                <option key={user.id} value={user.id}>
                                  {user.displayName || user.email}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="form-label" style={{ fontSize: 12, marginBottom: 4 }}>
                              Due Date
                            </label>
                            <div style={{ fontSize: 13, padding: "8px 12px", background: "var(--bg)", borderRadius: "var(--radius)" }}>
                              {item.dueAt ? new Date(item.dueAt).toLocaleString() : "Not set"}
                            </div>
                          </div>
                        </div>
                      )}
                      
                      <div
                        style={{
                          background: "var(--primary-light)",
                          border: "1px solid var(--primary)",
                          borderRadius: "var(--radius)",
                          padding: 12,
                          marginTop: 12,
                        }}
                      >
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--primary)", marginBottom: 4 }}>
                          📌 Source Reference (Traceability)
                        </div>
                        <div style={{ fontSize: 13, fontStyle: "italic", color: "var(--text)" }}>
                          "{item.sourceAcReference}"
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Instructions */}
        {checklist?.status === "draft" && (
          <div className="card" style={{ marginTop: 24, background: "var(--bg)" }}>
            <h4 style={{ marginBottom: 8 }}>Human Review Required</h4>
            <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
              Review each checklist item for accuracy and completeness. The <strong>source reference</strong> shows 
              which part of the BRD each item came from - this is your safeguard against AI hallucination. 
              Edit or delete items as needed before finalizing.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
