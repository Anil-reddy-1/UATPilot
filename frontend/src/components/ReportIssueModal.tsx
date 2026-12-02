/**
 * Report Issue Modal Component
 * Part of FR-006: Issue Reporting
 * Allows business users to report issues for checklist items
 */

import { useState } from "react";
import { api } from "../utils/api";
import { Sparkles, Loader2 } from "lucide-react";
import { errorMessage } from "@/lib/errors";

// Must match reportIssueSchema in backend/src/middleware/issueValidation.js
export const MIN_DESCRIPTION_LENGTH = 10;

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
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [error, setError] = useState("");
  const trimmedLength = description.trim().length;
  const isLongEnough = trimmedLength >= MIN_DESCRIPTION_LENGTH;

  const handleEnhance = async () => {
    if (!description.trim()) {
      setError("Please write some text to enhance.");
      return;
    }
    
    try {
      setIsEnhancing(true);
      setError("");
      const response = await api.enhanceIssue(description);
      if (response.success && response.data?.enhancedText) {
        setDescription(response.data.enhancedText);
      }
    } catch (err) {
      setError(errorMessage(err, "Failed to enhance description"));
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!description.trim()) {
      setError("Issue description is required");
      return;
    }
    if (!isLongEnough) {
      setError(`Please describe the issue in at least ${MIN_DESCRIPTION_LENGTH} characters.`);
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
    } catch (err) {
      setError(errorMessage(err, "Failed to report issue"));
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label className="form-label" style={{ marginBottom: 0 }}>Issue Description *</label>
                <button
                  type="button"
                  onClick={handleEnhance}
                  disabled={isEnhancing || !description.trim() || isSubmitting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 12px',
                    fontSize: 12,
                    fontWeight: 500,
                    borderRadius: 'var(--radius)',
                    background: 'var(--primary-bg)',
                    color: 'var(--primary)',
                    border: '1px solid var(--primary)',
                    cursor: (isEnhancing || !description.trim() || isSubmitting) ? 'not-allowed' : 'pointer',
                    opacity: (isEnhancing || !description.trim() || isSubmitting) ? 0.6 : 1,
                    transition: 'all 0.2s',
                  }}
                >
                  {isEnhancing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {isEnhancing ? "Enhancing..." : "Enhance with AI"}
                </button>
              </div>
              <textarea
                id="issue-description"
                className="form-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Describe the issue you encountered during testing..."
                required
                aria-label="Issue description"
                aria-describedby="issue-description-hint"
                disabled={isSubmitting}
              />
              <small
                id="issue-description-hint"
                style={{
                  color: "var(--text-secondary)",
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  marginTop: 4,
                }}
              >
                <span>
                  Provide clear details about what went wrong and how to reproduce it (at least{" "}
                  {MIN_DESCRIPTION_LENGTH} characters).
                </span>
                <span
                  aria-live="polite"
                  style={{
                    whiteSpace: "nowrap",
                    color: trimmedLength > 0 && !isLongEnough ? "var(--error, #dc2626)" : undefined,
                  }}
                >
                  {isLongEnough
                    ? `${trimmedLength} characters`
                    : `${MIN_DESCRIPTION_LENGTH - trimmedLength} more needed`}
                </span>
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
              disabled={isSubmitting || !isLongEnough}
            >
              {isSubmitting ? "Reporting..." : "Report Issue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
