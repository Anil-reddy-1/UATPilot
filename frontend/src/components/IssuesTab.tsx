/**
 * Issues Tab Component for PM/BA Dashboard
 * Part of FR-006 and FR-007
 * Displays all issues with status, severity, Jira link, and sync status
 */

import { useState, useEffect } from "react";
import { api } from "../utils/api";

interface Issue {
  id: string;
  checklistItemId: string;
  reportedBy: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  jiraIssueKey: string | null;
  jiraStatus: string | null;
  jiraSyncStatus: "success" | "failed" | "pending" | null;
  status: "open" | "assigned" | "resolved" | "closed";
  createdAt: string;
  updatedAt: string;
  reporter: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
  checklistItem: {
    id: string;
    description: string;
    status: string;
  } | null;
  brd: {
    id: string;
    title: string;
  } | null;
  checklist: {
    id: string;
    releaseName: string;
  } | null;
}

export function IssuesTab() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [severityFilter, setSeverityFilter] = useState<string>("");

  useEffect(() => {
    fetchIssues();
  }, [statusFilter, severityFilter]);

  const fetchIssues = async () => {
    try {
      setLoading(true);
      setError("");
      
      const params: any = {};
      if (statusFilter) params.status = statusFilter;
      if (severityFilter) params.severity = severityFilter;
      
      const response = await api.getIssues(params);
      setIssues(response.data.issues);
    } catch (err: any) {
      setError(err.message || "Failed to load issues");
    } finally {
      setLoading(false);
    }
  };

  const getSeverityBadgeClass = (severity: string) => {
    switch (severity) {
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

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "open":
        return "badge-error";
      case "assigned":
        return "badge-warning";
      case "resolved":
        return "badge-success";
      case "closed":
        return "badge-default";
      default:
        return "badge-default";
    }
  };

  const getSyncStatusBadgeClass = (syncStatus: string | null) => {
    switch (syncStatus) {
      case "success":
        return "badge-success";
      case "failed":
        return "badge-error";
      case "pending":
        return "badge-warning";
      default:
        return "badge-default";
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getJiraUrl = (baseUrl: string | undefined, issueKey: string) => {
    // Construct Jira URL - in production, baseUrl should come from config
    // For now, we'll just create a placeholder
    if (baseUrl) {
      return `${baseUrl}/browse/${issueKey}`;
    }
    return `https://jira.example.com/browse/${issueKey}`;
  };

  return (
    <div className="card">
      <div style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Reported Issues</h2>
        <button className="btn btn-sm btn-outline" onClick={fetchIssues}>
          <span style={{ marginRight: 4 }}>🔄</span> Refresh
        </button>
      </div>

      {/* Filters */}
      <div style={{ marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 200px" }}>
          <label className="form-label" style={{ fontSize: 12, marginBottom: 4 }}>
            Filter by Status
          </label>
          <select
            className="form-input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="assigned">Assigned</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
        </div>

        <div style={{ flex: "1 1 200px" }}>
          <label className="form-label" style={{ fontSize: 12, marginBottom: 4 }}>
            Filter by Severity
          </label>
          <select
            className="form-input"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
          >
            <option value="">All Severities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: 60 }}>
          <div className="spinner" />
          <p style={{ marginTop: 16 }}>Loading issues...</p>
        </div>
      ) : issues.length === 0 ? (
        <div style={{ textAlign: "center", padding: 60 }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
          <p style={{ color: "var(--text-secondary)", marginBottom: 8 }}>
            {statusFilter || severityFilter
              ? "No issues match the selected filters."
              : "No issues reported yet."}
          </p>
          <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
            Issues reported by business users during UAT will appear here.
          </p>
        </div>
      ) : (
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Release</th>
                <th>BRD</th>
                <th>Severity</th>
                <th>Status</th>
                <th>Jira</th>
                <th>Sync Status</th>
                <th>Reported By</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <tr key={issue.id}>
                  <td>
                    <div style={{ maxWidth: 300 }}>
                      <div style={{ fontSize: 14, marginBottom: 4 }}>
                        {issue.description.substring(0, 100)}
                        {issue.description.length > 100 ? "..." : ""}
                      </div>
                      {issue.checklistItem && (
                        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                          Item: {issue.checklistItem.description.substring(0, 60)}
                          {issue.checklistItem.description.length > 60 ? "..." : ""}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 13 }}>
                      {issue.checklist?.releaseName || "N/A"}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 13, maxWidth: 150 }}>
                      {issue.brd?.title || "N/A"}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${getSeverityBadgeClass(issue.severity)}`}>
                      {issue.severity}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${getStatusBadgeClass(issue.status)}`}>
                      {issue.status}
                    </span>
                    {issue.jiraStatus && (
                      <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                        Jira: {issue.jiraStatus}
                      </div>
                    )}
                  </td>
                  <td>
                    {issue.jiraIssueKey ? (
                      <a
                        href={getJiraUrl(undefined, issue.jiraIssueKey)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm btn-outline"
                        style={{ fontSize: 12 }}
                      >
                        {issue.jiraIssueKey}
                      </a>
                    ) : (
                      <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>
                        No Jira
                      </span>
                    )}
                  </td>
                  <td>
                    {issue.jiraSyncStatus ? (
                      <span className={`badge ${getSyncStatusBadgeClass(issue.jiraSyncStatus)}`}>
                        {issue.jiraSyncStatus}
                      </span>
                    ) : (
                      <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>—</span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: 13 }}>
                      {issue.reporter?.displayName || issue.reporter?.email || "Unknown"}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                      {formatDate(issue.createdAt)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary Stats */}
      {!loading && issues.length > 0 && (
        <div
          style={{
            marginTop: 16,
            padding: 12,
            background: "var(--bg)",
            borderRadius: "var(--radius)",
            display: "flex",
            gap: 24,
            fontSize: 13,
          }}
        >
          <div>
            <strong>Total Issues:</strong> {issues.length}
          </div>
          <div>
            <strong>Open:</strong>{" "}
            {issues.filter((i) => i.status === "open" || i.status === "assigned").length}
          </div>
          <div>
            <strong>Resolved:</strong>{" "}
            {issues.filter((i) => i.status === "resolved").length}
          </div>
          <div>
            <strong>Failed Sync:</strong>{" "}
            <span
              style={{
                color: issues.filter((i) => i.jiraSyncStatus === "failed").length > 0
                  ? "var(--danger)"
                  : "inherit",
              }}
            >
              {issues.filter((i) => i.jiraSyncStatus === "failed").length}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
