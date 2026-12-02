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

const statusConfig: Record<string, { label: string; variant: "default" | "success" | "neutral" | "info"; icon: typeof Clock }> = {
  draft: {
    label: "Draft",
    variant: "neutral",
    icon: FileText,
  },
  active: {
    label: "Active",
    variant: "info",
    icon: Clock,
  },
  archived: {
    label: "Archived",
    variant: "neutral",
    icon: Archive,
  },
};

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
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        title="UAT Checklists"
        description="Manage all UAT checklists across releases"
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Checklists"
          value={stats.total}
          icon={ClipboardList}
          iconColor="text-slate-600"
          iconBg="bg-slate-50"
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
          iconColor="text-slate-600"
          iconBg="bg-slate-50"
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
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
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
          iconColor="text-slate-500"
          iconBg="bg-slate-50"
          onClick={() => {
            setStatusFilter("archived");
            setCurrentPage(1);
          }}
          selected={statusFilter === "archived"}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 space-y-2">
              <Label htmlFor="search" className="text-xs">Search Checklists</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="search"
                  placeholder="Search by release name, BRD title, or ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-56 space-y-2">
              <Label htmlFor="status-filter" className="text-xs">Filter by Status</Label>
              <Select 
                value={statusFilter} 
                onValueChange={(value) => {
                  setStatusFilter(value);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger id="status-filter">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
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
                  <X className="h-4 w-4 mr-2" />
                  Clear Filters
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

      {/* Checklists List */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Checklists ({filteredChecklists.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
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
                  ? { label: "Clear Filters", onClick: clearFilters }
                  : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {filteredChecklists.map((checklist, index) => {
                const config = statusConfig[checklist.status];
                return (
                  <div
                    key={checklist.id}
                    className="group border rounded-lg p-5 hover:bg-muted/30 hover:shadow-sm transition-all duration-200 stagger-item"
                    style={{ animationDelay: `${index * 0.05}s` }}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0 space-y-3">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h3 className="font-semibold text-base">
                            {checklist.releaseName}
                          </h3>
                          <StatusBadge
                            status={config.label}
                            icon={config.icon}
                            variant={config.variant}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0" />
                            <span className="truncate max-w-xs">
                              {checklist.brd?.title || "Unknown BRD"}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <ClipboardList className="h-4 w-4 shrink-0" />
                            <span className="font-medium">{checklist.itemCount} items</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 shrink-0" />
                            <span className="text-xs">{formatDate(checklist.createdAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                          <span>Generated by {checklist.generatedByModel}</span>
                        </div>
                      </div>

                      <Button
                        onClick={() => navigate(`/checklist/${checklist.id}/review`)}
                        className="shrink-0"
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        Review
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-sm text-muted-foreground">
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
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <div className="flex items-center gap-1 px-3">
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
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Info Note */}
      <InfoCard
        icon={ClipboardList}
        title="Checklist Management"
        description="Draft checklists can be edited, assigned, and finalized. Active checklists are being worked on by business users. Archive completed checklists to keep your workspace organized."
      />
    </div>
  );
}
