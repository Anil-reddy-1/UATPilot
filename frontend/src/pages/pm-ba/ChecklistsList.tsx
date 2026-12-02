import { useCallback, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { InfoCard } from "@/components/ui/info-card";
import {
  ClipboardList,
  Search,
  Eye,
  Calendar,
  FileText,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Clock,
  Archive,
} from "lucide-react";
import { errorMessage } from "@/lib/errors";

interface Checklist {
  id: string;
  brdId: string;
  releaseName: string;
  generatedByModel: string;
  status: "draft" | "active" | "archived";
  createdAt: string;
  updatedAt: string;
  brd?: {
    title: string;
    filename: string;
  };
  itemCount: number;
}

interface PaginatedResponse {
  data: Checklist[];
  meta: {
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPrevPage: boolean;
    };
  };
}

export function ChecklistsList() {
  const navigate = useNavigate();
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 20;

  // Loading and errors belong to a query: a new page/filter (or a retry) shows
  // the spinner and hides the previous error until its own result arrives.
  const [reloadTick, setReloadTick] = useState(0);
  const queryKey = `${currentPage}|${statusFilter}|${reloadTick}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const loading = loadedKey !== queryKey;
  const error = failure?.key === queryKey ? failure.message : "";
  const fetchChecklists = useCallback(() => setReloadTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    const params: Parameters<typeof api.getChecklists>[0] = { page: currentPage, limit };
    if (statusFilter !== "all") params.status = statusFilter;
    api
      .getChecklists(params)
      .then((response: PaginatedResponse) => {
        if (cancelled) return;
        setChecklists(response.data || []);
        if (response.meta?.pagination) {
          setTotalPages(response.meta.pagination.totalPages);
          setTotalCount(response.meta.pagination.total);
        }
      })
      .catch((err) => {
        if (!cancelled) setFailure({ key: queryKey, message: errorMessage(err, "Failed to fetch checklists") });
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(queryKey);
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey, currentPage, statusFilter]);

  const clearFilters = () => {
    setStatusFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const filteredChecklists = checklists.filter((checklist) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      checklist.releaseName.toLowerCase().includes(query) ||
      checklist.brd?.title.toLowerCase().includes(query) ||
      checklist.id.toLowerCase().includes(query)
    );
  });

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const stats = {
    total: totalCount,
    draft: checklists.filter((c) => c.status === "draft").length,
    active: checklists.filter((c) => c.status === "active").length,
    archived: checklists.filter((c) => c.status === "archived").length,
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="UAT checklists"
        description="Manage all UAT checklists across releases"
      />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total checklists"
          value={stats.total}
          icon={ClipboardList}
          tone="brand"
          onClick={() => {
            setStatusFilter("all");
            setCurrentPage(1);
          }}
          selected={statusFilter === "all"}
        />
        <StatCard
          label="Draft"
          value={stats.draft}
          icon={FileText}
          tone="neutral"
          onClick={() => {
            setStatusFilter("draft");
            setCurrentPage(1);
          }}
          selected={statusFilter === "draft"}
        />
        <StatCard
          label="Active"
          value={stats.active}
          icon={Clock}
          tone="info"
          onClick={() => {
            setStatusFilter("active");
            setCurrentPage(1);
          }}
          selected={statusFilter === "active"}
        />
        <StatCard
          label="Archived"
          value={stats.archived}
          icon={Archive}
          tone="neutral"
          onClick={() => {
            setStatusFilter("archived");
            setCurrentPage(1);
          }}
          selected={statusFilter === "archived"}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 space-y-2">
              <Label htmlFor="search" className="text-xs">Search checklists</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden />
                <Input
                  id="search"
                  placeholder="Search by release name, BRD title, or ID…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-56 space-y-2">
              <Label htmlFor="status-filter" className="text-xs">Filter by status</Label>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger id="status-filter" className="w-full">
                  <Filter className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            {(statusFilter !== "all" || searchQuery) && (
              <div className="flex items-end">
                <Button variant="outline" onClick={clearFilters}>
                  <X className="h-4 w-4 mr-2" aria-hidden />
                  Clear filters
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Error State */}
      {error && (
        <ErrorState message={error} onRetry={fetchChecklists} />
      )}

      {/* Checklists */}
      <Card className="gap-0 pb-0">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            Checklists
            <span className="tabular text-sm font-normal text-muted-foreground">{filteredChecklists.length}</span>
          </CardTitle>
        </CardHeader>
        {loading ? (
          <LoadingState message="Loading checklists…" />
        ) : filteredChecklists.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No checklists found"
            description={
              searchQuery || statusFilter !== "all"
                ? "Try adjusting your filters to see more results."
                : "Upload a BRD and generate a checklist to get started."
            }
            action={
              (searchQuery || statusFilter !== "all")
                ? { label: "Clear filters", onClick: clearFilters }
                : undefined
            }
          />
        ) : (
          <ul className="divide-y">
            {filteredChecklists.map((checklist) => (
              <li
                key={checklist.id}
                className="flex flex-col gap-3 px-4 py-4 transition-colors duration-150 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{checklist.releaseName}</h3>
                    <StatusBadge status={checklist.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate max-w-xs">{checklist.brd?.title || "Unknown BRD"}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ClipboardList className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="tabular">{checklist.itemCount} items</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {formatDate(checklist.createdAt)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      Generated by {checklist.generatedByModel}
                    </span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/checklist/${checklist.id}/review`)}
                  className="shrink-0 self-start sm:self-center"
                >
                  <Eye className="h-4 w-4 mr-1.5" aria-hidden />
                  Review
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <Card size="sm">
          <CardContent>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="tabular text-sm text-muted-foreground">
                Showing {Math.min((currentPage - 1) * limit + 1, totalCount)} to{" "}
                {Math.min(currentPage * limit, totalCount)} of {totalCount} checklists
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" aria-hidden />
                  Previous
                </Button>
                <div className="tabular flex items-center gap-1 px-3">
                  <span className="text-sm font-medium">{currentPage}</span>
                  <span className="text-sm text-muted-foreground">of</span>
                  <span className="text-sm font-medium">{totalPages}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" aria-hidden />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Info Note */}
      <InfoCard
        icon={ClipboardList}
        title="Checklist management"
        description="Draft checklists can be edited, assigned, and finalized. Active checklists are being worked on by business users. Archive completed checklists to keep your workspace organized."
      />
    </div>
  );
}
