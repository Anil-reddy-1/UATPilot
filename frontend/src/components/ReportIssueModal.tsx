/**
 * Report Issue Modal Component
 * Part of FR-006: Issue Reporting
 * Allows business users to report issues for checklist items
 */

import { useState } from "react";
import { api } from "../utils/api";

interface ReportIssueModalProps {
  checklistItemId: string;
  checklistItemDescription: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ReportIssueModal({
  checklistItemId,
  checklistItemDescription,
  onClose,
  onSuccess,
}: ReportIssueModalProps) {
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!description.trim()) {
      setError("Issue description is required");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await api.reportIssue(checklistItemId, {
        description: description.trim(),
        severity,
      });

      // Show success message if Jira sync failed
      if (response.warning) {
        alert(response.warning);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to report issue");
    } finally {
      setIsSubmitting(false);
    }
  };

  const getSeverityBadgeClass = (sev: string) => {
    switch (sev) {
      case "low":
        return "badge-default";
      case "medium":
        return "badge-info";
      case "high":
        return "badge-warning";
      case "critical":
        return "badge-error";
      default:
        return "badge-default";
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-header">
          <h3>Report Issue</h3>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="modal-body">
            {error && (
              <div className="alert alert-error" style={{ marginBottom: 16 }}>
                {error}
              </div>
            )}

            <div
              style={{
                marginBottom: 16,
                padding: 12,
                background: "var(--bg)",
                borderRadius: "var(--radius)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: "var(--text-secondary)",
                  marginBottom: 4,
                }}
              >
                Checklist Item
              </div>
              <div style={{ fontSize: 14 }}>{checklistItemDescription}</div>
            </div>

            <div className="form-group">
              <label className="form-label">Issue Description *</label>
              <textarea
                className="form-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Describe the issue you encountered during testing..."
                required
                disabled={isSubmitting}
              />
              <small
                style={{
                  color: "var(--text-secondary)",
                  display: "block",
                  marginTop: 4,
                }}
              >
                Provide clear details about what went wrong and how to reproduce it
              </small>
            </div>

            <div className="form-group">
              <label className="form-label">Severity *</label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(["low", "medium", "high", "critical"] as const).map((sev) => (
                  <label
                    key={sev}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "8px 12px",
                      border: "1px solid var(--border)",
                      borderRadius: "var(--radius)",
                      cursor: "pointer",
                      background:
                        severity === sev
                          ? "var(--primary-bg)"
                          : "var(--bg)",
                      borderColor:
                        severity === sev
                          ? "var(--primary)"
                          : "var(--border)",
                    }}
                  >
                    <input
                      type="radio"
                      name="severity"
                      value={sev}
                      checked={severity === sev}
                      onChange={(e) =>
                        setSeverity(
                          e.target.value as "low" | "medium" | "high" | "critical"
                        )
                      }
                      disabled={isSubmitting}
                    />
                    <span className={`badge ${getSeverityBadgeClass(sev)}`}>
                      {sev.charAt(0).toUpperCase() + sev.slice(1)}
                    </span>
                  </label>
                ))}
              </div>
              <small
                style={{
                  color: "var(--text-secondary)",
                  display: "block",
                  marginTop: 8,
                }}
              >
                <strong>Low:</strong> Minor cosmetic issue • <strong>Medium:</strong>{" "}
                Affects functionality but has workaround • <strong>High:</strong> Major
                feature broken • <strong>Critical:</strong> Blocking issue, cannot
                proceed
              </small>
            </div>

            <div
              style={{
                padding: 12,
                background: "var(--info-bg)",
                border: "1px solid var(--info)",
                borderRadius: "var(--radius)",
                fontSize: 13,
              }}
            >
              <strong>📋 Note:</strong> This issue will be automatically created in Jira
              and tracked for resolution. The checklist item status will be set to
              "issue_raised" until all issues are resolved.
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-error"
              disabled={isSubmitting || !description.trim()}
            >
              {isSubmitting ? "Reporting..." : "Report Issue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
