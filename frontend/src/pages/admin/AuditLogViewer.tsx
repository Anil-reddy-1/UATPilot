import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../components/Navbar";

import { api } from "../../utils/api";
import { errorMessage } from "../../lib/errors";

interface AuditLog {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    id: string;
    email: string;
    displayName: string | null;
    role: string;
  } | null;
}

interface PaginatedResponse {
  logs: AuditLog[];
  page: number;
  limit: number;
  total: number;
}

export function AuditLogViewer() {
  const navigate = useNavigate();


  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Pagination
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [total, setTotal] = useState(0);

  // Filters
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [actorId, setActorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Filter options (for dropdowns)
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [availableEntityTypes, setAvailableEntityTypes] = useState<string[]>([]);

  // Expanded row (to show metadata)
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchFilterOptions = useCallback(async () => {
    try {
      const filters = api.getAuditLogFilters();
      const [actionsRes, entityTypesRes] = await Promise.all([
        filters.actions,
        filters.entityTypes,
      ]);
      setAvailableActions(actionsRes.data || []);
      setAvailableEntityTypes(entityTypesRes.data || []);
    } catch (error) {
      console.error("Failed to fetch filter options:", error);
    }
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.getAuditLogs({
        entity_type: entityType || undefined,
        action: action || undefined,
        actor_id: actorId || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        page,
        limit,
      });

      const data: PaginatedResponse = response.data
        ? response
        : { logs: response.data || [], page: response.page, limit: response.limit, total: response.total };

      setLogs(data.logs || []);
      setTotal(data.total || 0);
    } catch (error) {
      setError(errorMessage(error, "Failed to load audit logs"));
    } finally {
      setLoading(false);
    }
  }, [page, limit, entityType, action, actorId, startDate, endDate]);

  // Loads start a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(fetchFilterOptions);
  }, [fetchFilterOptions]);

  useEffect(() => {
    void Promise.resolve().then(fetchAuditLogs);
  }, [fetchAuditLogs]);

  const handleResetFilters = () => {
    setEntityType("");
    setAction("");
    setActorId("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const getActionBadgeColor = (action: string) => {
    if (action.includes("generated") || action.includes("created")) return "badge-success";
    if (action.includes("deleted") || action.includes("rejected")) return "badge-error";
    if (action.includes("decided") || action.includes("approved")) return "badge-primary";
    if (action.includes("changed") || action.includes("updated")) return "badge-warning";
    return "badge-default";
  };

  const totalPages = Math.ceil(total / limit);

  if (loading && logs.length === 0) {
    return (
      <div className="dashboard">
        <Navbar />
        <div className="dashboard-content">
          <div style={{ textAlign: "center", padding: 60 }}>
            <div className="spinner" />
            <p style={{ marginTop: 16 }}>Loading audit logs...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard">
      <Navbar />
      <div className="dashboard-content">
        <div className="dashboard-header">
          <div>
            <h1>Audit Log Viewer</h1>
            <p style={{ color: "var(--text-secondary)", marginTop: 8 }}>
              Comprehensive audit trail for FR-011 compliance. Read-only, append-only logs.
            </p>
          </div>
          <button className="btn btn-outline" onClick={() => navigate(-1)}>
            Back
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: 24 }}>
            {error}
          </div>
        )}

        {/* Filters Card */}
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 16 }}>Filters</h3>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: 16 }}>
            <div>
              <label className="form-label" style={{ marginBottom: 4 }}>
                Entity Type
              </label>
              <select
                className="form-input"
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {availableEntityTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label" style={{ marginBottom: 4 }}>
                Action
              </label>
              <select
                className="form-input"
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All</option>
                {availableActions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="form-label" style={{ marginBottom: 4 }}>
                Actor ID (or 'null' for system)
              </label>
              <input
                type="text"
                className="form-input"
                value={actorId}
                onChange={(e) => {
                  setActorId(e.target.value);
                  setPage(1);
                }}
                placeholder="UUID or 'null'"
              />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: 16 }}>
            <div>
              <label className="form-label" style={{ marginBottom: 4 }}>
                Start Date
              </label>
              <input
                type="datetime-local"
                className="form-input"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="form-label" style={{ marginBottom: 4 }}>
                End Date
              </label>
              <input
                type="datetime-local"
                className="form-input"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <button className="btn btn-primary" onClick={() => fetchAuditLogs()}>
              Apply Filters
            </button>
            <button className="btn btn-outline" onClick={handleResetFilters}>
              Reset Filters
            </button>
          </div>
        </div>

        {/* Results Summary */}
        <div style={{ marginBottom: 16, color: "var(--text-secondary)", fontSize: 14 }}>
          Showing {logs.length === 0 ? 0 : (page - 1) * limit + 1} -{" "}
          {Math.min(page * limit, total)} of {total} audit logs
        </div>

        {/* Audit Logs Table */}
        <div className="card">
          {logs.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40 }}>
              <p style={{ color: "var(--text-secondary)" }}>
                No audit logs found matching the selected filters.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: "2px solid var(--border)", textAlign: "left" }}>
                    <th style={{ padding: "12px 8px", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                      Timestamp
                    </th>
                    <th style={{ padding: "12px 8px", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                      Action
                    </th>
                    <th style={{ padding: "12px 8px", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                      Entity
                    </th>
                    <th style={{ padding: "12px 8px", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                      Actor
                    </th>
                    <th style={{ padding: "12px 8px", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)" }}>
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <>
                      <tr
                        key={log.id}
                        style={{
                          borderBottom: "1px solid var(--border)",
                          cursor: "pointer",
                          background: expandedId === log.id ? "var(--primary-light)" : "transparent",
                        }}
                        onClick={() => setExpandedId(expandedId === log.id ? null : log.id)}
                      >
                        <td style={{ padding: "12px 8px", fontSize: 13 }}>
                          {formatDate(log.createdAt)}
                        </td>
                        <td style={{ padding: "12px 8px", fontSize: 13 }}>
                          <span className={`badge ${getActionBadgeColor(log.action)}`}>
                            {log.action}
                          </span>
                        </td>
                        <td style={{ padding: "12px 8px", fontSize: 13 }}>
                          <div style={{ fontWeight: 500 }}>{log.entityType}</div>
                          <div style={{ fontSize: 11, color: "var(--text-secondary)", fontFamily: "monospace" }}>
                            {log.entityId.substring(0, 8)}...
                          </div>
                        </td>
                        <td style={{ padding: "12px 8px", fontSize: 13 }}>
                          {log.actor ? (
                            <>
                              <div>{log.actor.displayName || log.actor.email}</div>
                              <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                                {log.actor.role}
                              </div>
                            </>
                          ) : (
                            <span style={{ fontStyle: "italic", color: "var(--text-secondary)" }}>
                              System
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 8px", fontSize: 13 }}>
                          <button
                            className="btn btn-sm btn-outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedId(expandedId === log.id ? null : log.id);
                            }}
                          >
                            {expandedId === log.id ? "Hide" : "Show"}
                          </button>
                        </td>
                      </tr>
                      {expandedId === log.id && (
                        <tr key={`${log.id}-details`}>
                          <td colSpan={5} style={{ padding: 16, background: "var(--bg)" }}>
                            <div style={{ marginBottom: 12 }}>
                              <strong style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                Full Entity ID:
                              </strong>
                              <div style={{ fontFamily: "monospace", fontSize: 12, marginTop: 4 }}>
                                {log.entityId}
                              </div>
                            </div>
                            {log.actorId && (
                              <div style={{ marginBottom: 12 }}>
                                <strong style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                  Actor ID:
                                </strong>
                                <div style={{ fontFamily: "monospace", fontSize: 12, marginTop: 4 }}>
                                  {log.actorId}
                                </div>
                              </div>
                            )}
                            <div>
                              <strong style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                Metadata:
                              </strong>
                              <pre
                                style={{
                                  marginTop: 8,
                                  padding: 12,
                                  background: "white",
                                  borderRadius: "var(--radius)",
                                  border: "1px solid var(--border)",
                                  fontSize: 11,
                                  fontFamily: "monospace",
                                  overflow: "auto",
                                  maxHeight: 300,
                                }}
                              >
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 12, marginTop: 24 }}>
            <button
              className="btn btn-outline"
              onClick={() => handlePageChange(page - 1)}
              disabled={page === 1 || loading}
            >
              Previous
            </button>
            <span style={{ fontSize: 14 }}>
              Page {page} of {totalPages}
            </span>
            <button
              className="btn btn-outline"
              onClick={() => handlePageChange(page + 1)}
              disabled={page === totalPages || loading}
            >
              Next
            </button>
          </div>
        )}

        {/* Read-Only Notice */}
        <div className="card" style={{ marginTop: 24, background: "var(--bg)", border: "1px solid var(--border)" }}>
          <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
            <strong>📋 Append-Only Audit Trail</strong>
            <p style={{ margin: "8px 0 0 0" }}>
              This audit log is read-only and append-only. No entries can be edited or deleted,
              ensuring a complete and tamper-proof audit trail for compliance with FR-011 requirements.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
