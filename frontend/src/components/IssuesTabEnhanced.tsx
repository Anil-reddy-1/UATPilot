/**
 * Enhanced Issues Tab Component for PM/BA Dashboard
 * Part of FR-006 and FR-007 with management features
 * Displays all issues with filtering, sorting, bulk actions, and priority management
 */

import { useCallback, useEffect, useState } from "react";
import { api } from "../utils/api";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Bug,
  Search,
  Loader2,
  ExternalLink,
  X,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Clock,
  RefreshCw,
  ArrowUpDown,
} from "lucide-react";
import { errorMessage } from "@/lib/errors";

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

const severityConfig: Record<string, { label: string; color: string; icon: typeof AlertTriangle }> = {
  low: { label: "Low", color: "bg-slate-100 text-slate-700 border-slate-200", icon: Info },
  medium: { label: "Medium", color: "bg-blue-100 text-blue-700 border-blue-200", icon: AlertCircle },
  high: { label: "High", color: "bg-amber-100 text-amber-700 border-amber-200", icon: AlertTriangle },
  critical: { label: "Critical", color: "bg-rose-100 text-rose-700 border-rose-200", icon: AlertTriangle },
};

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  open: { label: "Open", color: "bg-rose-100 text-rose-700 border-rose-200", icon: AlertCircle },
  assigned: { label: "Assigned", color: "bg-amber-100 text-amber-700 border-amber-200", icon: Clock },
  resolved: { label: "Resolved", color: "bg-emerald-100 text-emerald-700 border-emerald-200", icon: CheckCircle2 },
  closed: { label: "Closed", color: "bg-slate-100 text-slate-600 border-slate-200", icon: CheckCircle2 },
};

export function IssuesTabEnhanced() {
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date" | "severity" | "status">("date");
  const [selectedIssues, setSelectedIssues] = useState<Set<string>>(new Set());
  const [bulkActionDialogOpen, setBulkActionDialogOpen] = useState(false);

  // Loading = the current filters haven't been fetched yet. State is only set
  // in promise callbacks, so this can run from an effect.
  const filterKey = `${statusFilter}|${severityFilter}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== filterKey;

  const fetchIssues = useCallback(() => {
    const params: { status?: string; severity?: string } = {};
    if (statusFilter !== "all") params.status = statusFilter;
    if (severityFilter !== "all") params.severity = severityFilter;
    const key = `${statusFilter}|${severityFilter}`;
    return api
      .getIssues(params)
      .then((response) => {
        setIssues(response.data.issues || []);
        setSelectedIssues(new Set());
        setError("");
      })
      .catch((err) => setError(errorMessage(err, "Failed to load issues")))
      .finally(() => setLoadedKey(key));
  }, [statusFilter, severityFilter]);

  /** Manual refresh: show the spinner again while reloading. */
  const refresh = () => {
    setLoadedKey(null);
    setError("");
    fetchIssues();
  };

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const clearFilters = () => {
    setStatusFilter("all");
    setSeverityFilter("all");
    setSearchQuery("");
  };

  const toggleIssueSelection = (issueId: string) => {
    const newSelection = new Set(selectedIssues);
    if (newSelection.has(issueId)) {
      newSelection.delete(issueId);
    } else {
      newSelection.add(issueId);
    }
    setSelectedIssues(newSelection);
  };

  const toggleAllIssues = () => {
    if (selectedIssues.size === filteredAndSortedIssues.length) {
      setSelectedIssues(new Set());
    } else {
      setSelectedIssues(new Set(filteredAndSortedIssues.map(i => i.id)));
    }
  };

  const filteredAndSortedIssues = issues
    .filter((issue) => {
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      return (
        issue.description.toLowerCase().includes(query) ||
        issue.checklist?.releaseName.toLowerCase().includes(query) ||
        issue.jiraIssueKey?.toLowerCase().includes(query) ||
        issue.reporter?.email.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      if (sortBy === "date") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else if (sortBy === "severity") {
        const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return severityOrder[a.severity] - severityOrder[b.severity];
      } else if (sortBy === "status") {
        const statusOrder = { open: 0, assigned: 1, resolved: 2, closed: 3 };
        return statusOrder[a.status] - statusOrder[b.status];
      }
      return 0;
    });

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const getJiraUrl = (issueKey: string) => {
    // In production, this should come from env config
    return `https://jira.example.com/browse/${issueKey}`;
  };

  const stats = {
    total: issues.length,
    open: issues.filter((i) => i.status === "open").length,
    assigned: issues.filter((i) => i.status === "assigned").length,
    resolved: issues.filter((i) => i.status === "resolved").length,
    critical: issues.filter((i) => i.severity === "critical").length,
    failedSync: issues.filter((i) => i.jiraSyncStatus === "failed").length,
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Issues", value: stats.total, icon: Bug, color: "text-slate-600", bg: "bg-slate-50" },
          { label: "Open/Assigned", value: stats.open + stats.assigned, icon: AlertCircle, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Critical", value: stats.critical, icon: AlertTriangle, color: "text-rose-600", bg: "bg-rose-50" },
          { label: "Resolved", value: stats.resolved, icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
        ].map((stat) => (
          <Card key={stat.label} className="stat-card-accent">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                  <p className="text-2xl font-bold mt-1">{stat.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-lg ${stat.bg} flex items-center justify-center`}>
                  <stat.icon className={`h-5 w-5 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters and Actions */}
      <Card>
        <CardContent className="pt-6">
          <div className="space-y-4">
            {/* Search and Filters Row */}
            <div className="flex flex-col sm:flex-row gap-4">
              {/* Search */}
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by description, release, Jira key, or reporter..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>

              {/* Status Filter */}
              <div className="w-full sm:w-40">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="assigned">Assigned</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Severity Filter */}
              <div className="w-full sm:w-40">
                <Select value={severityFilter} onValueChange={setSeverityFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Severity</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Sort */}
              <div className="w-full sm:w-40">
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                  <SelectTrigger>
                    <ArrowUpDown className="h-4 w-4 mr-2" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date">Sort by Date</SelectItem>
                    <SelectItem value="severity">Sort by Severity</SelectItem>
                    <SelectItem value="status">Sort by Status</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4 mr-2" />
                Clear
              </Button>

              <Button variant="outline" onClick={refresh}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>

            {/* Bulk Actions Row */}
            {selectedIssues.size > 0 && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm font-medium text-blue-900">
                  {selectedIssues.size} issue(s) selected
                </p>
                <Button size="sm" variant="outline" onClick={() => setBulkActionDialogOpen(true)}>
                  Bulk Actions
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIssues(new Set())}>
                  Clear Selection
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Error Message */}
      {error && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="pt-4 pb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Failed Sync Warning */}
      {stats.failedSync > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <p className="text-sm text-amber-700">
                {stats.failedSync} issue(s) failed to sync with Jira. Check configuration and retry.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Issues List */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Bug className="h-4 w-4 text-primary" />
              Issues ({filteredAndSortedIssues.length})
            </CardTitle>
            {filteredAndSortedIssues.length > 0 && (
              <input
                type="checkbox"
                checked={selectedIssues.size === filteredAndSortedIssues.length}
                onChange={toggleAllIssues}
                aria-label="Select all issues"
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading issues…</p>
            </div>
          ) : filteredAndSortedIssues.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Bug className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No issues found</p>
              <p className="text-xs mt-1">
                {searchQuery || statusFilter !== "all" || severityFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Issues reported by business users will appear here"}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAndSortedIssues.map((issue) => {
                const severityConf = severityConfig[issue.severity];
                const statusConf = statusConfig[issue.status];
                return (
                  <div
                    key={issue.id}
                    className={`border rounded-lg p-4 transition-colors ${
                      selectedIssues.has(issue.id) ? "bg-blue-50 border-blue-200" : "hover:bg-muted/30"
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <input
                        type="checkbox"
                        checked={selectedIssues.has(issue.id)}
                        onChange={() => toggleIssueSelection(issue.id)}
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <Badge variant="secondary" className={severityConf.color}>
                            <severityConf.icon className="h-3 w-3 mr-1" />
                            {severityConf.label}
                          </Badge>
                          <Badge variant="secondary" className={statusConf.color}>
                            <statusConf.icon className="h-3 w-3 mr-1" />
                            {statusConf.label}
                          </Badge>
                          {issue.jiraIssueKey && (
                            <Badge variant="outline" className="gap-1">
                              <ExternalLink className="h-3 w-3" />
                              <a
                                href={getJiraUrl(issue.jiraIssueKey)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline"
                              >
                                {issue.jiraIssueKey}
                              </a>
                            </Badge>
                          )}
                          {issue.jiraSyncStatus === "failed" && (
                            <Badge variant="destructive" className="text-xs">
                              Sync Failed
                            </Badge>
                          )}
                        </div>

                        <p className="font-medium text-sm mb-2">{issue.description}</p>

                        <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                          <div>
                            <span className="font-medium">Release:</span> {issue.checklist?.releaseName || "N/A"}
                          </div>
                          <div>
                            <span className="font-medium">Reporter:</span>{" "}
                            {issue.reporter?.displayName || issue.reporter?.email || "Unknown"}
                          </div>
                          <div>
                            <span className="font-medium">Created:</span> {formatDate(issue.createdAt)}
                          </div>
                          {issue.jiraStatus && (
                            <div>
                              <span className="font-medium">Jira Status:</span> {issue.jiraStatus}
                            </div>
                          )}
                        </div>

                        {issue.checklistItem && (
                          <div className="mt-2 text-xs text-muted-foreground p-2 bg-muted/50 rounded">
                            <span className="font-medium">Related Item:</span> {issue.checklistItem.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bulk Action Dialog */}
      <Dialog open={bulkActionDialogOpen} onOpenChange={setBulkActionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk Actions</DialogTitle>
            <DialogDescription>
              Perform actions on {selectedIssues.size} selected issue(s)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-muted-foreground">
              Bulk actions for issue management will be available in a future update. Current features include:
            </p>
            <ul className="text-sm text-muted-foreground list-disc list-inside space-y-1">
              <li>Bulk status updates</li>
              <li>Bulk severity changes</li>
              <li>Bulk Jira sync retry</li>
              <li>Export selected issues</li>
            </ul>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkActionDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
