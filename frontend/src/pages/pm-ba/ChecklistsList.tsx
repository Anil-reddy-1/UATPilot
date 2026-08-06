import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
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
  ClipboardList,
  Search,
  Loader2,
  Eye,
  Calendar,
  FileText,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  Clock,
  Archive,
} from "lucide-react";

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

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft: {
    label: "Draft",
    color: "bg-slate-100 text-slate-700 border-slate-200",
    icon: FileText,
  },
  active: {
    label: "Active",
    color: "bg-blue-100 text-blue-700 border-blue-200",
    icon: Clock,
  },
  archived: {
    label: "Archived",
    color: "bg-slate-100 text-slate-600 border-slate-200",
    icon: Archive,
  },
};

export function ChecklistsList() {
  const navigate = useNavigate();
  const [checklists, setChecklists] = useState<Checklist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 20;

  useEffect(() => {
    fetchChecklists();
  }, [currentPage, statusFilter]);

  const fetchChecklists = async () => {
    try {
      setLoading(true);
      setError("");
      const params: any = {
        page: currentPage,
        limit,
      };
      if (statusFilter !== "all") params.status = statusFilter;

      const response: PaginatedResponse = await api.getChecklists(params);
      setChecklists(response.data || []);
      if (response.meta?.pagination) {
        setTotalPages(response.meta.pagination.totalPages);
        setTotalCount(response.meta.pagination.total);
      }
    } catch (error: any) {
      setError(error.message || "Failed to fetch checklists");
    } finally {
      setLoading(false);
    }
  };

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
      <div>
        <h1 className="text-3xl font-bold">UAT Checklists</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage all UAT checklists across releases
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Checklists", value: stats.total, filter: "all", icon: ClipboardList, color: "text-slate-600", bg: "bg-slate-50" },
          { label: "Draft", value: stats.draft, filter: "draft", icon: FileText, color: "text-slate-600", bg: "bg-slate-50" },
          { label: "Active", value: stats.active, filter: "active", icon: Clock, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Archived", value: stats.archived, filter: "archived", icon: Archive, color: "text-slate-500", bg: "bg-slate-50" },
        ].map((stat) => (
          <Card
            key={stat.filter}
            className={`cursor-pointer transition-all ${statusFilter === stat.filter ? "ring-2 ring-primary" : ""}`}
            onClick={() => {
              setStatusFilter(stat.filter);
              setCurrentPage(1);
            }}
          >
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

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by release name, BRD title, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Status Filter */}
            <div className="w-full sm:w-48">
              <Select value={statusFilter} onValueChange={(value) => {
                setStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger>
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
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="pt-4 pb-4">
            <p className="text-sm text-rose-700">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Checklists List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            Checklists ({filteredChecklists.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading checklists…</p>
            </div>
          ) : filteredChecklists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ClipboardList className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No checklists found</p>
              <p className="text-xs mt-1">
                {searchQuery || statusFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Upload a BRD and generate a checklist to get started"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredChecklists.map((checklist) => {
                const config = statusConfig[checklist.status];
                return (
                  <div
                    key={checklist.id}
                    className="border rounded-lg p-4 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-lg">
                            {checklist.releaseName}
                          </h3>
                          <Badge variant="secondary" className={config.color}>
                            <config.icon className="h-3 w-3 mr-1" />
                            {config.label}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3">
                          <div className="flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5" />
                            <span>{checklist.brd?.title || "Unknown BRD"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <ClipboardList className="h-3.5 w-3.5" />
                            <span>{checklist.itemCount} items</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            <span className="text-xs">Created {formatDate(checklist.createdAt)}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Sparkles className="h-3 w-3" />
                          <span>Generated by {checklist.generatedByModel}</span>
                        </div>
                      </div>

                      <Button
                        onClick={() =>
                          navigate(`/checklist/${checklist.id}/review`)
                        }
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
            <div className="flex items-center justify-between">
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
                <span className="text-sm text-muted-foreground px-2">
                  Page {currentPage} of {totalPages}
                </span>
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
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <ClipboardList className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium">Checklist Management</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                Draft checklists can be edited, assigned, and finalized. Active checklists are
                being worked on by business users. Archive completed checklists to keep your
                workspace organized.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
