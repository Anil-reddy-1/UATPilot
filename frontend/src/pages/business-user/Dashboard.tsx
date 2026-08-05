import { useState, useEffect } from "react";
import { Navbar } from "../../components/Navbar";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../utils/api";
import { ReportIssueModal } from "../../components/ReportIssueModal";

interface ChecklistItem {
  id: string;
  checklistId: string;
  sourceAcReference: string;
  description: string;
  assignedTo: string;
  status: "pending" | "in_progress" | "completed" | "blocked" | "issue_raised";
  comment: string | null;
  evidenceUrl: string | null;
  dueAt: string | null;
  completedAt: string | null;
  createdAt: string;
  checklist?: {
    id: string;
    releaseName: string;
    status: string;
  };
}

// Valid status transitions based on backend state machine
const STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ["in_progress", "blocked"],
  in_progress: ["completed", "blocked", "pending"],
  completed: ["pending"],
  blocked: ["pending", "in_progress"],
  issue_raised: ["pending", "in_progress"],
};

export function BusinessUserDashboard() {
  const { profile } = useAuth();
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  
  // Form state for status update
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState("");
  const [comment, setComment] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  
  // Form state for issue reporting
  const [reportingIssueForItem, setReportingIssueForItem] = useState<ChecklistItem | null>(null);

  useEffect(() => {
    fetchMyItems();
  }, []);

  const fetchMyItems = async () => {
    try {
      setLoading(true);
      // Fetch all checklists - backend will filter to show only assigned items for business_user
      // In a real app, you'd have an endpoint like /api/v1/checklist-items/my-items
      // For now, we'll fetch via a specific checklist or implement a workaround
      
      // TODO: This needs a proper endpoint /api/v1/checklist-items/assigned-to-me
      // For now, showing placeholder
      setItems([]);
      setError("API endpoint /my-items not yet implemented. Showing placeholder.");
    } catch (error: any) {
      setError(error.message || "Failed to load checklist items");
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "pending":
        return "badge-default";
      case "in_progress":
        return "badge-info";
      case "completed":
        return "badge-success";
      case "blocked":
        return "badge-warning";
      case "issue_raised":
        return "badge-error";
      default:
        return "badge-default";
    }
  };

  const getValidTransitions = (currentStatus: string): string[] => {
    return STATUS_TRANSITIONS[currentStatus] || [];
  };

  const openStatusModal = (item: ChecklistItem) => {
    setSelectedItemId(item.id);
    setNewStatus(item.status);
    setComment(item.comment || "");
    setEvidenceUrl(item.evidenceUrl || "");
  };

  const closeStatusModal = () => {
    setSelectedItemId(null);
    setNewStatus("");
    setComment("");
    setEvidenceUrl("");
  };

  const handleStatusUpdate = async () => {
    if (!selectedItemId || !newStatus) return;

    setUpdatingId(selectedItemId);
    try {
      await api.updateChecklistItemStatus(
        selectedItemId,
        newStatus,
        comment.trim() || undefined,
        evidenceUrl.trim() || undefined
      );

      // Refresh items
      await fetchMyItems();
      closeStatusModal();
    } catch (error: any) {
      alert(`Failed to update status: ${error.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const openReportIssueModal = (item: ChecklistItem) => {
    setReportingIssueForItem(item);
  };

  const closeReportIssueModal = () => {
    setReportingIssueForItem(null);
  };

  const handleIssueReported = () => {
    // Refresh items to show updated status
    fetchMyItems();
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const selectedItem = items.find((item) => item.id === selectedItemId);

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <h1>My Checklist Items</h1>
          <p>Welcome back, {profile?.displayName || profile?.email}. Your assigned UAT tasks.</p>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 24 }}>
            {error}
          </div>
        )}

        <div className="card">
          <h2 style={{ marginBottom: 16 }}>Assigned Tasks</h2>

          {loading ? (
            <div style={{ textAlign: "center", padding: 60 }}>
              <div className="spinner" />
              <p style={{ marginTop: 16 }}>Loading your tasks...</p>
            </div>
          ) : items.length === 0 ? (
            <div style={{ textAlign: "center", padding: 60 }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>📋</div>
              <p style={{ color: "var(--text-secondary)", marginBottom: 8 }}>
                No checklist items assigned to you yet.
              </p>
              <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                Your PM/BA will assign UAT tasks to you once they're ready.
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Release</th>
                    <th>Status</th>
                    <th>Due Date</th>
                    <th>Comment</th>
                    <th>Evidence</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ maxWidth: 400 }}>{item.description}</div>
                      </td>
                      <td>{item.checklist?.releaseName || "N/A"}</td>
                      <td>
                        <span className={`badge ${getStatusBadgeClass(item.status)}`}>
                          {item.status.replace("_", " ")}
                        </span>
                      </td>
                      <td>{formatDate(item.dueAt)}</td>
                      <td>
                        <div style={{ maxWidth: 200, fontSize: 13 }}>
                          {item.comment || <span style={{ color: "var(--text-secondary)" }}>—</span>}
                        </div>
                      </td>
                      <td>
                        {item.evidenceUrl ? (
                          <a href={item.evidenceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">
                            View
                          </a>
                        ) : (
                          <span style={{ color: "var(--text-secondary)" }}>—</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => openStatusModal(item)}
                            disabled={updatingId === item.id}
                          >
                            Update Status
                          </button>
                          <button
                            className="btn btn-sm btn-error"
                            onClick={() => openReportIssueModal(item)}
                            disabled={updatingId === item.id}
                            title="Report an issue with this task"
                          >
                            Report Issue
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Status Update Modal */}
        {selectedItemId && selectedItem && (
          <div className="modal-overlay" onClick={closeStatusModal}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>Update Task Status</h3>
                <button className="modal-close" onClick={closeStatusModal}>
                  ×
                </button>
              </div>

              <div className="modal-body">
                <div style={{ marginBottom: 16, padding: 12, background: "var(--bg)", borderRadius: "var(--radius)" }}>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>Task</div>
                  <div style={{ fontSize: 14 }}>{selectedItem.description}</div>
                </div>

                <div className="form-group">
                  <label className="form-label">Status *</label>
                  <select
                    className="form-input"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                  >
                    <option value={selectedItem.status}>{selectedItem.status.replace("_", " ")} (current)</option>
                    {getValidTransitions(selectedItem.status).map((status) => (
                      <option key={status} value={status}>
                        {status.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                  <small style={{ color: "var(--text-secondary)", display: "block", marginTop: 4 }}>
                    Only valid status transitions are shown
                  </small>
                </div>

                <div className="form-group">
                  <label className="form-label">Comment</label>
                  <textarea
                    className="form-input"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={3}
                    placeholder="Add notes about this update (optional)"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Evidence URL</label>
                  <input
                    type="url"
                    className="form-input"
                    value={evidenceUrl}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                    placeholder="https://example.com/screenshot.png (optional)"
                  />
                  <small style={{ color: "var(--text-secondary)", display: "block", marginTop: 4 }}>
                    Link to screenshot, document, or other evidence
                  </small>
                </div>
              </div>

              <div className="modal-footer">
                <button className="btn btn-outline" onClick={closeStatusModal}>
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  onClick={handleStatusUpdate}
                  disabled={updatingId === selectedItemId || !newStatus}
                >
                  {updatingId === selectedItemId ? "Updating..." : "Update Status"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Report Issue Modal */}
        {reportingIssueForItem && (
          <ReportIssueModal
            checklistItemId={reportingIssueForItem.id}
            checklistItemDescription={reportingIssueForItem.description}
            onClose={closeReportIssueModal}
            onSuccess={handleIssueReported}
          />
        )}
      </div>
    </div>
  );
}
