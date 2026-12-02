import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { Loader2 } from "lucide-react";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/errors";

interface Signoff {
  id: string;
  checklistId: string;
  generatedByModel: string;
  summaryText: string;
  completionStats: {
    total: number;
    completed: number;
    notCompleted: number;
  };
  issueStats: {
    total: number;
    open: number;
    assigned: number;
    resolved: number;
    closed: number;
    resolvedIssues?: Array<{
      description: string;
      severity: string;
      status: string;
    }>;
  };
  status: "draft" | "ready" | "approved" | "rejected";
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  cancelledReason?: string | null;
  createdAt: string;
  decider?: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
  checklist?: {
    id: string;
    releaseName: string;
    status: string;
    brdId: string;
  };
}

export function SignoffReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [signoff, setSignoff] = useState<Signoff | null>(null);
  // Spinner while the sign-off for the current route id hasn't arrived yet, and
  // while it's being re-fetched after a decision.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loading = loadedId !== (id ?? null) || refreshing;
  const [error, setError] = useState("");
  
  // Decision state
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api
      .getSignoff(id)
      .then((response) => {
        if (!cancelled) setSignoff(response.data);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load sign-off"));
      })
      .finally(() => {
        if (!cancelled) setLoadedId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const fetchSignoff = async () => {
    if (!id) return;
    try {
      setRefreshing(true);
      const response = await api.getSignoff(id);
      setSignoff(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load sign-off"));
    } finally {
      setRefreshing(false);
    }
  };

  const handleApprove = async () => {
    if (!confirm("Approve this sign-off? This will mark the UAT as complete and approved for release.")) {
      return;
    }

    setSubmitting(true);
    try {
      await api.decideSignoff(signoff!.id, "approved");
      setNotice({ tone: "success", text: "Sign-off approved. The checklist is now locked." });
      await fetchSignoff(); // Refresh to show updated status
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't approve: ${errorMessage(error, "unexpected error")}` });
      await fetchSignoff();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      setNotice({ tone: "error", text: "Add a reason so the project manager knows what to fix." });
      return;
    }

    setSubmitting(true);
    try {
      await api.decideSignoff(signoff!.id, "rejected", rejectionReason.trim());
      setNotice({ tone: "success", text: "Sign-off rejected. The checklist is back in testing for rework." });
      setShowRejectModal(false);
      await fetchSignoff(); // Refresh to show updated status
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't reject: ${errorMessage(error, "unexpected error")}` });
    } finally {
      setSubmitting(false);
    }
  };

  const canMakeDecision = () => {
    // BR-002: Only business_owner can approve/reject
    return profile?.role === "business_owner" && signoff?.status === "ready";
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mb-2" />
        <p className="text-sm">Loading sign-off…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-4">
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>
        <button className="text-sm underline text-muted-foreground" onClick={() => navigate(-1)}>
          ← Go Back
        </button>
      </div>
    );
  }

  if (!signoff) {
    return null;
  }

  const isBusinessOwner = profile?.role === "business_owner";
  const statusColor = {
    ready: "warning",
    approved: "success",
    rejected: "error",
    draft: "default",
  }[signoff.status] || "default";

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
        {notice && <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice>}
        {signoff.status === "draft" && signoff.cancelledReason && (
          <Notice tone="error">
            This sign-off was withdrawn: {signoff.cancelledReason}. A new summary will be generated once every item passes again.
          </Notice>
        )}
        <div className="dashboard-header">
          <div>
            <h1>UAT Sign-Off Review</h1>
            <p style={{ color: "var(--text-secondary)", marginTop: 8 }}>
              {signoff.checklist?.releaseName || "Release"}
            </p>
          </div>
          <button className="btn btn-outline" onClick={() => navigate(-1)}>
            Go Back
          </button>
        </div>

        {/* Status Banner */}
        {signoff.status === "approved" && (
          <div
            className="card"
            style={{
              marginBottom: 24,
              background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
              color: "white",
              border: "none",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <div style={{ fontSize: 48 }}>✓</div>
              <div>
                <h3 style={{ margin: 0, color: "white" }}>Sign-Off Approved</h3>
                <p style={{ margin: "4px 0 0 0", opacity: 0.9 }}>
                  Approved by {signoff.decider?.displayName || signoff.decider?.email || "Business Owner"} on{" "}
                  {signoff.decidedAt ? new Date(signoff.decidedAt).toLocaleString() : "N/A"}
                </p>
              </div>
            </div>
          </div>
        )}

        {signoff.status === "rejected" && (
          <div
            className="card"
            style={{
              marginBottom: 24,
              background: "var(--error-light)",
              border: "2px solid var(--error)",
            }}
          >
            <div style={{ display: "flex", alignItems: "start", gap: 16 }}>
              <div style={{ fontSize: 32, color: "var(--error)" }}>✕</div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, color: "var(--error)" }}>Sign-Off Rejected</h3>
                <p style={{ margin: "4px 0 8px 0", color: "var(--text-secondary)" }}>
                  Rejected by {signoff.decider?.displayName || signoff.decider?.email || "Business Owner"} on{" "}
                  {signoff.decidedAt ? new Date(signoff.decidedAt).toLocaleString() : "N/A"}
                </p>
                <div style={{ 
                  padding: 12, 
                  background: "white", 
                  borderRadius: "var(--radius)", 
                  border: "1px solid var(--error)" 
                }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--error)", marginBottom: 4 }}>
                    Rejection Reason:
                  </div>
                  <div style={{ fontSize: 14, lineHeight: 1.6 }}>
                    {signoff.rejectionReason || "No reason provided"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* AI Summary */}
        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 16 }}>
            <h3 style={{ margin: 0 }}>Executive Summary</h3>
            <span className={`badge badge-${statusColor}`} style={{ textTransform: "capitalize" }}>
              {signoff.status}
            </span>
          </div>
          
          <div style={{ 
            background: "var(--bg)", 
            padding: 20, 
            borderRadius: "var(--radius)", 
            border: "1px solid var(--border)",
            lineHeight: 1.8,
            fontSize: 15,
          }}>
            {signoff.summaryText}
          </div>

          <div style={{ 
            marginTop: 12, 
            fontSize: 12, 
            color: "var(--text-secondary)", 
            fontStyle: "italic" 
          }}>
            Generated by {signoff.generatedByModel} on {new Date(signoff.createdAt).toLocaleString()}
          </div>
        </div>

        {/* Completion Statistics */}
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 16 }}>Checklist Completion Statistics</h3>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
            <div style={{ 
              padding: 20, 
              background: "var(--primary-light)", 
              borderRadius: "var(--radius)", 
              textAlign: "center",
              border: "2px solid var(--primary)",
            }}>
              <div style={{ fontSize: 36, fontWeight: 700, color: "var(--primary)" }}>
                {signoff.completionStats.completed}
              </div>
              <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
                Items Completed
              </div>
            </div>
            
            <div style={{ 
              padding: 20, 
              background: "var(--bg)", 
              borderRadius: "var(--radius)", 
              textAlign: "center",
              border: "1px solid var(--border)",
            }}>
              <div style={{ fontSize: 36, fontWeight: 700 }}>
                {signoff.completionStats.total}
              </div>
              <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4 }}>
                Total Items
              </div>
            </div>
          </div>

          {signoff.completionStats.notCompleted > 0 && (
            <div style={{ 
              marginTop: 16, 
              padding: 12, 
              background: "var(--warning-light)", 
              borderRadius: "var(--radius)",
              border: "1px solid var(--warning)",
            }}>
              <strong>⚠️ Warning:</strong> {signoff.completionStats.notCompleted} item(s) were not completed when this sign-off was generated.
            </div>
          )}
        </div>

        {/* Issue Statistics */}
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 16 }}>Issue Statistics</h3>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16, marginBottom: 20 }}>
            <div style={{ padding: 16, background: "var(--bg)", borderRadius: "var(--radius)", textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 600 }}>{signoff.issueStats.total}</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Total Issues</div>
            </div>
            <div style={{ padding: 16, background: "var(--success-light)", borderRadius: "var(--radius)", textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 600, color: "var(--success)" }}>{signoff.issueStats.resolved}</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Resolved</div>
            </div>
            <div style={{ padding: 16, background: "var(--success-light)", borderRadius: "var(--radius)", textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 600, color: "var(--success)" }}>{signoff.issueStats.closed}</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Closed</div>
            </div>
            <div style={{ padding: 16, background: "var(--error-light)", borderRadius: "var(--radius)", textAlign: "center" }}>
              <div style={{ fontSize: 28, fontWeight: 600, color: "var(--error)" }}>
                {signoff.issueStats.open + signoff.issueStats.assigned}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>Outstanding</div>
            </div>
          </div>

          {signoff.issueStats.resolvedIssues && signoff.issueStats.resolvedIssues.length > 0 && (
            <div>
              <h4 style={{ fontSize: 14, marginBottom: 12 }}>Resolved Issues During UAT:</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {signoff.issueStats.resolvedIssues.map((issue, index) => (
                  <div
                    key={index}
                    style={{
                      padding: 12,
                      background: "var(--bg)",
                      borderRadius: "var(--radius)",
                      border: "1px solid var(--border)",
                      fontSize: 13,
                    }}
                  >
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span className={`badge badge-${issue.severity === "critical" || issue.severity === "high" ? "error" : "default"}`}>
                        {issue.severity}
                      </span>
                      <span className="badge badge-success">{issue.status}</span>
                      <span style={{ flex: 1 }}>{issue.description}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Decision Controls (BR-002: business_owner ONLY) */}
        {canMakeDecision() && (
          <div className="card" style={{ background: "var(--primary-light)", border: "2px solid var(--primary)" }}>
            <h3 style={{ marginBottom: 8 }}>Business Owner Decision Required</h3>
            <p style={{ color: "var(--text-secondary)", marginBottom: 20, fontSize: 14 }}>
              As the business owner, you have the sole authority to approve or reject this sign-off. 
              Your decision is final and will be recorded in the audit log.
            </p>
            
            <div style={{ display: "flex", gap: 12 }}>
              <button
                className="btn btn-primary"
                onClick={handleApprove}
                disabled={submitting}
                style={{ flex: 1, padding: "12px 24px", fontSize: 16 }}
              >
                {submitting ? "Processing..." : "✓ Approve Sign-Off"}
              </button>
              <button
                className="btn btn-danger"
                onClick={() => setShowRejectModal(true)}
                disabled={submitting}
                style={{ flex: 1, padding: "12px 24px", fontSize: 16 }}
              >
                ✕ Reject Sign-Off
              </button>
            </div>
          </div>
        )}

        {/* Read-Only Message for Non-Business-Owner */}
        {!isBusinessOwner && signoff.status === "ready" && (
          <div className="card" style={{ background: "var(--bg)", border: "1px solid var(--border)" }}>
            <div style={{ textAlign: "center", padding: 20 }}>
              <p style={{ color: "var(--text-secondary)", margin: 0 }}>
                <strong>Awaiting Business Owner Approval</strong>
                <br />
                Only the business_owner role can approve or reject this sign-off.
              </p>
            </div>
          </div>
        )}

        {/* Rejection Modal */}
        {showRejectModal && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0, 0, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
            }}
            onClick={() => !submitting && setShowRejectModal(false)}
          >
            <div
              className="card"
              style={{ width: "100%", maxWidth: 500, margin: 20 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ marginBottom: 16 }}>Reject Sign-Off</h3>
              
              <p style={{ color: "var(--text-secondary)", marginBottom: 16, fontSize: 14 }}>
                You are about to reject this sign-off. The checklist will be set back to "active" status for rework. 
                <strong> A rejection reason is required for accountability.</strong>
              </p>

              <div style={{ marginBottom: 20 }}>
                <label className="form-label" style={{ marginBottom: 8 }}>
                  Rejection Reason <span style={{ color: "var(--error)" }}>*</span>
                </label>
                <textarea
                  className="form-input"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Explain why this sign-off is being rejected..."
                  rows={5}
                  style={{ width: "100%", resize: "vertical" }}
                  disabled={submitting}
                />
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                  {rejectionReason.trim().length} characters
                </div>
              </div>

              <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
                <button
                  className="btn btn-outline"
                  onClick={() => setShowRejectModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-danger"
                  onClick={handleReject}
                  disabled={submitting || !rejectionReason.trim()}
                >
                  {submitting ? "Rejecting..." : "Confirm Rejection"}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
