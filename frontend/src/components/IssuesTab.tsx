/**
 * Issues Tab Component for PM/BA Dashboard
 * Part of FR-006 and FR-007
 * Displays all issues with status, severity, Jira link, and sync status
 */

import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/ui/notice";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "../utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DataTable,
  DataTableHeader,
  DataTableBody,
  DataTableRow,
  DataTableHead,
  DataTableCell
} from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Bug, RefreshCw, ExternalLink, AlertCircle, CheckCircle2, X } from "lucide-react";
import { errorMessage } from "@/lib/errors";
import { TONE_CLASSES } from "@/lib/status";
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
  resolutionNote?: string | null;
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
  const [error, setError] = useState("");

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [resolving, setResolving] = useState<Issue | null>(null);
  const [resolution, setResolution] = useState<{ status: "resolved" | "closed"; note: string }>({ status: "resolved", note: "" });
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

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
        setIssues(response.data.issues);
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

  const submitResolution = async () => {
    if (!resolving || !resolution.note.trim()) return;
    setActionBusy(resolving.id);
    try {
      await api.resolveIssue(resolving.id, { status: resolution.status, resolution_note: resolution.note.trim() });
      setActionNotice({ tone: "success", text: "Issue updated. If it was the item's last open issue, the tester has been asked to retest." });
      setResolving(null);
      setResolution({ status: "resolved", note: "" });
      fetchIssues();
    } catch (err) {
      setActionNotice({ tone: "error", text: errorMessage(err, "Couldn't update the issue.") });
    } finally {
      setActionBusy(null);
    }
  };

  const retryJira = async (issue: Issue) => {
    setActionBusy(issue.id);
    try {
      const res = await api.retryJiraSync(issue.id);
      const key = res.data?.jiraIssueKey || res.data?.issue?.jiraIssueKey;
      setActionNotice({ tone: "success", text: key ? `Synced to Jira as ${key}.` : "Already synced to Jira." });
      fetchIssues();
    } catch (err) {
      setActionNotice({ tone: "error", text: `${errorMessage(err, "Jira sync failed")}. You can resolve the issue manually instead.` });
    } finally {
      setActionBusy(null);
    }
  };

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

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
    if (baseUrl) {
      return `${baseUrl}/browse/${issueKey}`;
    }
    return `https://jira.example.com/browse/${issueKey}`;
  };

  const clearFilters = () => {
    setStatusFilter("all");
    setSeverityFilter("all");
  };

  const hasActiveFilters = statusFilter !== "all" || severityFilter !== "all";

  const stats = {
    total: issues.length,
    open: issues.filter((i) => i.status === "open" || i.status === "assigned").length,
    resolved: issues.filter((i) => i.status === "resolved").length,
    failedSync: issues.filter((i) => i.jiraSyncStatus === "failed").length,
  };

  return (
    <div className="space-y-4">
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row items-center justify-between gap-4 border-b py-4">
          <CardTitle className="flex items-center gap-2">
            <Bug className="h-4 w-4 text-muted-foreground" aria-hidden />
            Reported issues
          </CardTitle>
          <Button onClick={refresh} variant="outline" size="sm" disabled={loading}>
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} aria-hidden />
            Refresh
          </Button>
        </CardHeader>

        <CardContent className="space-y-4 py-4">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 space-y-2">
              <Label htmlFor="status-filter" className="text-xs">Filter by status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status-filter" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="assigned">Assigned</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="closed">Closed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 space-y-2">
              <Label htmlFor="severity-filter" className="text-xs">Filter by severity</Label>
              <Select value={severityFilter} onValueChange={setSeverityFilter}>
                <SelectTrigger id="severity-filter" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All severities</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasActiveFilters && (
              <div className="flex items-end">
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  <X className="h-4 w-4 mr-2" aria-hidden />
                  Clear filters
                </Button>
              </div>
            )}
          </div>

          {/* Error State */}
          {error && <ErrorState message={error} onRetry={refresh} />}

          {/* Loading State */}
          {loading && !error && <LoadingState message="Loading issues…" />}

          {/* Empty State */}
          {!loading && !error && issues.length === 0 && (
            <EmptyState
              icon={hasActiveFilters ? AlertCircle : CheckCircle2}
              title={hasActiveFilters ? "No issues match filters" : "No issues reported yet"}
              description={
                hasActiveFilters
                  ? "Try adjusting your filters to see more results."
                  : "Issues reported by business users during UAT will appear here."
              }
              action={hasActiveFilters ? { label: "Clear filters", onClick: clearFilters } : undefined}
            />
          )}

          {actionNotice && (
            <Notice tone={actionNotice.tone} onDismiss={() => setActionNotice(null)}>{actionNotice.text}</Notice>
          )}
        </CardContent>

        {/* Issues table */}
        {!loading && !error && issues.length > 0 && (
          <>
            <DataTable>
              <DataTableHeader>
                <tr>
                  <DataTableHead>Description</DataTableHead>
                  <DataTableHead hideOnMobile>Release</DataTableHead>
                  <DataTableHead hideOnMobile>BRD</DataTableHead>
                  <DataTableHead>Severity</DataTableHead>
                  <DataTableHead>Status</DataTableHead>
                  <DataTableHead hideOnMobile>Jira</DataTableHead>
                  <DataTableHead hideOnMobile>Sync</DataTableHead>
                  <DataTableHead hideOnMobile>Reported by</DataTableHead>
                  <DataTableHead hideOnMobile>Created</DataTableHead>
                  <DataTableHead>
                    <span className="sr-only">Actions</span>
                  </DataTableHead>
                </tr>
              </DataTableHeader>
              <DataTableBody>
                {issues.map((issue) => (
                  <DataTableRow key={issue.id}>
                    <DataTableCell className="max-w-xs">
                      <div className="space-y-1">
                        <p className="text-sm font-medium leading-snug line-clamp-2">{issue.description}</p>
                        {issue.checklistItem && (
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            Item: {issue.checklistItem.description}
                          </p>
                        )}
                        {/* Mobile-only additional info */}
                        <div className="flex flex-wrap gap-2 mt-2 sm:hidden">
                          <span className="text-xs text-muted-foreground">{issue.checklist?.releaseName || "N/A"}</span>
                          {issue.jiraIssueKey && (
                            <a
                              href={getJiraUrl(undefined, issue.jiraIssueKey)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-primary hover:underline underline-offset-2"
                            >
                              {issue.jiraIssueKey}
                            </a>
                          )}
                        </div>
                      </div>
                    </DataTableCell>
                    <DataTableCell hideOnMobile>
                      <span className="text-sm">{issue.checklist?.releaseName || "N/A"}</span>
                    </DataTableCell>
                    <DataTableCell className="max-w-[150px]" hideOnMobile>
                      <span className="text-sm truncate block">{issue.brd?.title || "N/A"}</span>
                    </DataTableCell>
                    <DataTableCell>
                      <StatusBadge status={issue.severity} />
                    </DataTableCell>
                    <DataTableCell>
                      <div className="space-y-1">
                        <StatusBadge status={issue.status} />
                        {issue.jiraStatus && (
                          <p className="text-xs text-muted-foreground hidden sm:block">Jira: {issue.jiraStatus}</p>
                        )}
                      </div>
                    </DataTableCell>
                    <DataTableCell hideOnMobile>
                      {issue.jiraIssueKey ? (
                        <a
                          href={getJiraUrl(undefined, issue.jiraIssueKey)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-primary hover:underline underline-offset-2"
                        >
                          {issue.jiraIssueKey}
                          <ExternalLink className="h-3 w-3" aria-hidden />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">No Jira</span>
                      )}
                    </DataTableCell>
                    <DataTableCell hideOnMobile>
                      {issue.jiraSyncStatus ? (
                        <StatusBadge status={issue.jiraSyncStatus === "pending" ? "sync_pending" : issue.jiraSyncStatus} />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </DataTableCell>
                    <DataTableCell hideOnMobile>
                      <span className="text-sm">{issue.reporter?.displayName || issue.reporter?.email || "Unknown"}</span>
                    </DataTableCell>
                    <DataTableCell className="text-xs text-muted-foreground whitespace-nowrap" hideOnMobile>
                      {formatDate(issue.createdAt)}
                    </DataTableCell>
                    <DataTableCell>
                      {["open", "assigned"].includes(issue.status) ? (
                        <div className="flex flex-col gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setResolving(issue)} disabled={actionBusy === issue.id}>
                            Resolve
                          </Button>
                          {issue.jiraSyncStatus === "failed" && (
                            <Button size="sm" variant="ghost" onClick={() => retryJira(issue)} disabled={actionBusy === issue.id}>
                              Retry Jira
                            </Button>
                          )}
                        </div>
                      ) : issue.resolutionNote ? (
                        <span className="text-xs text-muted-foreground line-clamp-2" title={issue.resolutionNote}>
                          {issue.resolutionNote}
                        </span>
                      ) : null}
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>

            {/* Summary stats */}
            <dl className="flex flex-wrap gap-x-6 gap-y-1 border-t bg-muted/30 px-4 py-3 text-sm">
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Total</dt>
                <dd className="tabular font-semibold">{stats.total}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Open</dt>
                <dd className="tabular font-semibold">{stats.open}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Resolved</dt>
                <dd className={cn("tabular font-semibold", TONE_CLASSES.success.text)}>{stats.resolved}</dd>
              </div>
              <div className="flex items-center gap-1.5">
                <dt className="text-muted-foreground">Failed sync</dt>
                <dd className={cn("tabular font-semibold", stats.failedSync > 0 && TONE_CLASSES.danger.text)}>
                  {stats.failedSync}
                </dd>
              </div>
            </dl>
          </>
        )}
      </Card>

      <Dialog open={Boolean(resolving)} onOpenChange={(o) => !o && setResolving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resolve issue</DialogTitle>
            <DialogDescription>
              Use this when the fix is confirmed outside Jira, or Jira isn't available. The note is kept in the audit trail{resolving?.jiraIssueKey ? ` and added to ${resolving.jiraIssueKey}` : ""}.
            </DialogDescription>
          </DialogHeader>
          {resolving && <p className="text-sm rounded-md bg-muted px-3 py-2">{resolving.description}</p>}
          <div className="space-y-2">
            <Label htmlFor="resolution-outcome">Outcome</Label>
            <Select value={resolution.status} onValueChange={(v) => setResolution({ ...resolution, status: v as "resolved" | "closed" })}>
              <SelectTrigger id="resolution-outcome" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="resolved">Fixed</SelectItem>
                <SelectItem value="closed">Closed without a fix</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="resolution-note">What happened?</Label>
            <Textarea
              id="resolution-note"
              rows={3}
              placeholder="Fixed in build 42, verified on staging."
              value={resolution.note}
              onChange={(e) => setResolution({ ...resolution, note: e.target.value })}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setResolving(null)}>Cancel</Button>
            <Button onClick={submitResolution} disabled={!resolution.note.trim() || actionBusy === resolving?.id}>
              Save outcome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
