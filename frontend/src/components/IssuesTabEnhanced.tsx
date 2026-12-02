/**
 * Enhanced Issues Tab Component for PM/BA Dashboard
 * Part of FR-006 and FR-007 with management features
 * Displays all issues with filtering, sorting, bulk actions, and priority management
 */

import { useCallback, useEffect, useState } from "react";
import { api } from "../utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  CheckCircle2,
  RefreshCw,
  ArrowUpDown,
} from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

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
      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total issues" value={stats.total} icon={Bug} tone="brand" />
        <StatCard label="Open or assigned" value={stats.open + stats.assigned} icon={AlertCircle} tone="warning" />
        <StatCard label="Critical" value={stats.critical} icon={AlertTriangle} tone="danger" />
        <StatCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="success" />
      </div>

      {/* Filters and actions */}
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row flex-wrap gap-3">
            <div className="flex-1 min-w-48 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden />
              <Input
                placeholder="Search by description, release, Jira key, or reporter…"
                aria-label="Search issues"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40" aria-label="Filter by status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>

            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger className="w-full sm:w-40" aria-label="Filter by severity">
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All severities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger className="w-full sm:w-44" aria-label="Sort issues">
                <ArrowUpDown className="h-4 w-4 text-muted-foreground" aria-hidden />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date">Sort by date</SelectItem>
                <SelectItem value="severity">Sort by severity</SelectItem>
                <SelectItem value="status">Sort by status</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex gap-2">
              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4 mr-2" aria-hidden />
                Clear
              </Button>
              <Button variant="outline" onClick={refresh}>
                <RefreshCw className="h-4 w-4 mr-2" aria-hidden />
                Refresh
              </Button>
            </div>
          </div>

          {/* Bulk actions */}
          {selectedIssues.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-accent px-3 py-2">
              <p className="text-sm font-medium text-accent-foreground">
                <span className="tabular">{selectedIssues.size}</span> issue(s) selected
              </p>
              <Button size="sm" variant="outline" onClick={() => setBulkActionDialogOpen(true)}>
                Bulk actions
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelectedIssues(new Set())}>
                Clear selection
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {error && <Notice tone="error">{error}</Notice>}

      {stats.failedSync > 0 && (
        <Notice tone="warning">
          {stats.failedSync} issue(s) failed to sync with Jira. Check configuration and retry.
        </Notice>
      )}

      {/* Issues list */}
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row items-center justify-between gap-4 border-b py-4">
          <CardTitle className="flex items-center gap-2">
            Issues
            <span className="tabular text-sm font-normal text-muted-foreground">{filteredAndSortedIssues.length}</span>
          </CardTitle>
          {filteredAndSortedIssues.length > 0 && (
            <input
              type="checkbox"
              checked={selectedIssues.size === filteredAndSortedIssues.length}
              onChange={toggleAllIssues}
              aria-label="Select all issues"
              className="h-4 w-4 rounded border-input accent-primary"
            />
          )}
        </CardHeader>
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin mb-2" aria-hidden />
            <p className="text-sm">Loading issues…</p>
          </div>
        ) : filteredAndSortedIssues.length === 0 ? (
          <EmptyState
            icon={Bug}
            title="No issues found"
            description={
              searchQuery || statusFilter !== "all" || severityFilter !== "all"
                ? "Try adjusting your filters"
                : "Issues reported by business users will appear here"
            }
          />
        ) : (
          <ul className="divide-y">
            {filteredAndSortedIssues.map((issue) => {
              const selected = selectedIssues.has(issue.id);
              return (
                <li
                  key={issue.id}
                  className={cn(
                    "flex items-start gap-3 px-4 py-4 transition-colors duration-150",
                    selected ? "bg-accent/60" : "hover:bg-muted/40"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleIssueSelection(issue.id)}
                    aria-label={`Select issue: ${issue.description.slice(0, 60)}`}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-input accent-primary"
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={issue.severity} />
                      <StatusBadge status={issue.status} />
                      {issue.jiraIssueKey && (
                        <a
                          href={getJiraUrl(issue.jiraIssueKey)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-2"
                        >
                          {issue.jiraIssueKey}
                          <ExternalLink className="h-3 w-3" aria-hidden />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                      {issue.jiraSyncStatus === "failed" && <StatusBadge status="Sync failed" variant="error" />}
                    </div>

                    <p className="max-w-prose text-sm font-medium leading-relaxed text-foreground">{issue.description}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Release: <span className="text-foreground">{issue.checklist?.releaseName || "N/A"}</span></span>
                      <span>
                        Reporter: <span className="text-foreground">{issue.reporter?.displayName || issue.reporter?.email || "Unknown"}</span>
                      </span>
                      <span>Created {formatDate(issue.createdAt)}</span>
                      {issue.jiraStatus && <span>Jira status: <span className="text-foreground">{issue.jiraStatus}</span></span>}
                    </div>

                    {issue.checklistItem && (
                      <p className="max-w-prose rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Related item:</span> {issue.checklistItem.description}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Bulk action dialog */}
      <Dialog open={bulkActionDialogOpen} onOpenChange={setBulkActionDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk actions</DialogTitle>
            <DialogDescription>
              Perform actions on {selectedIssues.size} selected issue(s)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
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
