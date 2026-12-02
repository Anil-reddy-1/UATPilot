import { useState, useEffect, useCallback } from "react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ScrollText,
  Search,
  Loader2,
  Calendar,
  User,
  FileText,
  Filter,
  X,
  Download,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface AuditLog {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    email: string;
    displayName: string | null;
  } | null;
}

const actionColors: Record<string, string> = {
  created: "bg-emerald-100 text-emerald-700 border-emerald-200",
  updated: "bg-blue-100 text-blue-700 border-blue-200",
  deleted: "bg-rose-100 text-rose-700 border-rose-200",
  generated: "bg-violet-100 text-violet-700 border-violet-200",
  assigned: "bg-amber-100 text-amber-700 border-amber-200",
  status_changed: "bg-slate-100 text-slate-700 border-slate-200",
  approved: "bg-emerald-100 text-emerald-700 border-emerald-200",
  rejected: "bg-rose-100 text-rose-700 border-rose-200",
};

const getActionColor = (action: string): string => {
  const key = Object.keys(actionColors).find((k) => action.includes(k));
  return key ? actionColors[key] : "bg-slate-100 text-slate-700 border-slate-200";
};

export function AuditLog() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [entityTypeFilter, setEntityTypeFilter] = useState<string>("all");
  const [actionFilter, setActionFilter] = useState<string>("all");
  const [brdFilter, setBrdFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedLog, setExpandedLog] = useState<string | null>(null);
  const [entityTypes, setEntityTypes] = useState<string[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [brds, setBrds] = useState<Array<{ id: string; title: string; releaseName: string }>>([]);
  const limit = 50;

  const fetchFilters = useCallback(async () => {
    try {
      const [actionsRes, entityTypesRes, brdsRes] = await Promise.all([
        api.getAuditLogFilters().actions,
        api.getAuditLogFilters().entityTypes,
        api.getAuditLogFilters().brds,
      ]);
      setActions(actionsRes.data || []);
      setEntityTypes(entityTypesRes.data || []);
      setBrds(brdsRes.data || []);
    } catch (error) {
      console.error("Failed to fetch filters:", error);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params: NonNullable<Parameters<typeof api.getAuditLogs>[0]> = {
        page: currentPage,
        limit,
      };
      if (entityTypeFilter !== "all") params.entity_type = entityTypeFilter;
      if (actionFilter !== "all") params.action = actionFilter;
      if (brdFilter !== "all") params.brd_id = brdFilter;

      const response = await api.getAuditLogs(params);
      setLogs(response.data || []);
      if (response.meta?.pagination) {
        setTotalPages(response.meta.pagination.totalPages);
        setTotalCount(response.meta.pagination.total);
      }
    } catch (error) {
      setError(errorMessage(error, "Failed to fetch audit logs"));
    } finally {
      setLoading(false);
    }
  }, [currentPage, entityTypeFilter, actionFilter, brdFilter]);

  // Loads start a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(fetchFilters);
  }, [fetchFilters]);

  useEffect(() => {
    void Promise.resolve().then(fetchLogs);
  }, [fetchLogs]);

  const clearFilters = () => {
    setEntityTypeFilter("all");
    setActionFilter("all");
    setBrdFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const filteredLogs = logs.filter((log) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      log.action.toLowerCase().includes(query) ||
      log.entityType.toLowerCase().includes(query) ||
      log.entityId.toLowerCase().includes(query) ||
      log.actor?.email.toLowerCase().includes(query)
    );
  });

  const toggleExpanded = (logId: string) => {
    setExpandedLog((prev) => (prev === logId ? null : logId));
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

  const exportLogs = () => {
    const csv = [
      ["Timestamp", "Actor", "Action", "Entity Type", "Entity ID", "Metadata"].join(","),
      ...filteredLogs.map((log) =>
        [
          log.createdAt,
          log.actor?.email || "System",
          log.action,
          log.entityType,
          log.entityId,
          JSON.stringify(log.metadata),
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-log-${new Date().toISOString()}.csv`;
    a.click();
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Audit Log</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Complete history of system actions and changes
          </p>
        </div>
        <Button onClick={exportLogs} disabled={filteredLogs.length === 0}>
          <Download className="h-4 w-4 mr-2" />
          Export CSV
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by action, entity, or actor..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Entity Type Filter */}
            <div className="w-full sm:w-48">
              <Select value={entityTypeFilter} onValueChange={(v) => { setEntityTypeFilter(v); setCurrentPage(1); }}>
                <SelectTrigger>
                  <FileText className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Entity type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  {entityTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Action Filter */}
            <div className="w-full sm:w-48">
              <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setCurrentPage(1); }}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Action" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Actions</SelectItem>
                  {actions.map((action) => (
                    <SelectItem key={action} value={action}>
                      {action}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* BRD Filter */}
            <div className="w-full sm:w-56">
              <Select value={brdFilter} onValueChange={(v) => { setBrdFilter(v); setCurrentPage(1); }}>
                <SelectTrigger>
                  <FileText className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by BRD" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All BRDs</SelectItem>
                  {brds.map((brd) => (
                    <SelectItem key={brd.id} value={brd.id}>
                      {brd.releaseName || brd.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            {(entityTypeFilter !== "all" || actionFilter !== "all" || brdFilter !== "all" || searchQuery) && (
              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4 mr-2" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="pt-4 pb-4">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Audit Logs */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-primary" />
            Audit Events ({filteredLogs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading audit logs…</p>
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ScrollText className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No audit logs found</p>
              <p className="text-xs mt-1">
                {searchQuery || entityTypeFilter !== "all" || actionFilter !== "all" || brdFilter !== "all"
                  ? "Try adjusting your filters"
                  : "No audit events have been recorded yet"}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="border rounded-lg p-4 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-2">
                          <Badge variant="secondary" className={getActionColor(log.action)}>
                            {log.action}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {log.entityType}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {log.entityId.slice(0, 8)}...
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-muted-foreground mb-2">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5" />
                            <span>{log.actor?.email || log.actor?.displayName || "System"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            <span className="text-xs">{formatDate(log.createdAt)}</span>
                          </div>
                        </div>

                        {log.metadata && Object.keys(log.metadata).length > 0 && (
                          <div className="mt-2">
                            <button
                              onClick={() => toggleExpanded(log.id)}
                              className="text-xs text-primary hover:underline flex items-center gap-1"
                            >
                              {expandedLog === log.id ? (
                                <>
                                  <ChevronUp className="h-3 w-3" /> Hide metadata
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="h-3 w-3" /> Show metadata
                                </>
                              )}
                            </button>
                            {expandedLog === log.id && (
                              <pre className="mt-2 p-3 bg-muted rounded text-xs overflow-x-auto">
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages} ({totalCount} total events)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
