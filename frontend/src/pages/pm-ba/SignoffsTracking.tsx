import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { InfoCard } from "@/components/ui/info-card";
import { Notice } from "@/components/ui/notice";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";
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
  CheckSquare,
  Search,
  Loader2,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Filter,
  X,
  Calendar,
  Sparkles,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { errorMessage } from "@/lib/errors";

interface Signoff {
  id: string;
  checklistId: string;
  generatedByModel: string;
  summaryText: string;
  status: "ready" | "approved" | "rejected";
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  checklist?: {
    id: string;
    releaseName: string;
    status: string;
    brdId: string;
    brd?: {
      title: string;
    };
  };
  decider?: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
}

interface PaginatedResponse {
  data: Signoff[];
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

export function SignoffsTracking() {
  const navigate = useNavigate();
  const [signoffs, setSignoffs] = useState<Signoff[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const limit = 20;

  // Loading and errors belong to a query: a new page/filter shows the spinner
  // and hides the previous error until its own result arrives.
  const queryKey = `${currentPage}|${statusFilter}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const loading = loadedKey !== queryKey;
  const error = failure?.key === queryKey ? failure.message : "";

  useEffect(() => {
    let cancelled = false;
    const params: Parameters<typeof api.getSignoffs>[0] = { page: currentPage, limit };
    if (statusFilter !== "all") params.status = statusFilter;
    api
      .getSignoffs(params)
      .then((response: PaginatedResponse) => {
        if (cancelled) return;
        setSignoffs(response.data || []);
        if (response.meta?.pagination) {
          setTotalPages(response.meta.pagination.totalPages);
          setTotalCount(response.meta.pagination.total);
        }
      })
      .catch((err) => {
        if (!cancelled) setFailure({ key: queryKey, message: errorMessage(err, "Failed to fetch signoffs") });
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

  const filteredSignoffs = signoffs.filter((signoff) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      signoff.checklist?.releaseName.toLowerCase().includes(query) ||
      signoff.checklist?.brd?.title.toLowerCase().includes(query) ||
      signoff.id.toLowerCase().includes(query)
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
    ready: signoffs.filter((s) => s.status === "ready").length,
    approved: signoffs.filter((s) => s.status === "approved").length,
    rejected: signoffs.filter((s) => s.status === "rejected").length,
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Sign-off tracking"
        description="Monitor sign-off requests and approval decisions"
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {([
          { label: "Total", value: stats.total, filter: "all", icon: CheckSquare, tone: "neutral" },
          { label: "Pending", value: stats.ready, filter: "ready", icon: Clock, tone: "signoff" },
          { label: "Approved", value: stats.approved, filter: "approved", icon: CheckCircle2, tone: "success" },
          { label: "Rejected", value: stats.rejected, filter: "rejected", icon: XCircle, tone: "danger" },
        ] as const).map((stat) => (
          <StatCard
            key={stat.filter}
            label={stat.label}
            value={stat.value}
            icon={stat.icon}
            tone={stat.tone}
            onClick={() => {
              setStatusFilter(stat.filter);
              setCurrentPage(1);
            }}
            selected={statusFilter === stat.filter}
          />
        ))}
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <Card className="gap-0">
        <CardHeader className="border-b">
          <CardTitle>
            Sign-off requests <span className="tabular ml-1 font-normal text-muted-foreground">{filteredSignoffs.length}</span>
          </CardTitle>
          <div className="mt-3 flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input
                placeholder="Search by release name, BRD title, or ID..."
                aria-label="Search sign-off requests"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="w-full sm:w-48">
              <Select value={statusFilter} onValueChange={(value) => {
                setStatusFilter(value);
                setCurrentPage(1);
              }}>
                <SelectTrigger aria-label="Filter by status">
                  <Filter className="h-4 w-4 mr-2" aria-hidden />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="ready">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(statusFilter !== "all" || searchQuery) && (
              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-0">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" aria-hidden />
              <p className="text-sm">Loading signoffs…</p>
            </div>
          ) : filteredSignoffs.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No sign-off requests"
              description={
                searchQuery || statusFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Sign-off requests will appear here once you generate them from completed checklists"
              }
            />
          ) : (
            <ul className={cn("divide-y", totalPages <= 1 && "-mb-(--card-spacing)")}>
              {filteredSignoffs.map((signoff) => (
                <li key={signoff.id} className="px-4 py-4 transition-colors hover:bg-muted/30">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">
                          {signoff.checklist?.releaseName || "Unknown release"}
                        </h3>
                        <StatusBadge status={signoff.status} />
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="h-3.5 w-3.5" aria-hidden />
                          {signoff.checklist?.brd?.title || "Unknown BRD"}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <Calendar className="h-3.5 w-3.5" aria-hidden />
                          Created {formatDate(signoff.createdAt)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden />
                          {signoff.generatedByModel}
                        </span>
                      </div>

                      {signoff.status !== "ready" && signoff.decidedAt && (
                        <p className="mt-2 text-sm text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {signoff.status === "approved" ? "Approved" : "Rejected"}
                          </span>{" "}
                          by {signoff.decider?.displayName || signoff.decider?.email || "Unknown"} on{" "}
                          {formatDate(signoff.decidedAt)}
                        </p>
                      )}

                      {signoff.rejectionReason && (
                        <div className="mt-3 rounded-lg bg-muted/50 p-3 text-sm">
                          <p className={cn("font-medium", TONE_CLASSES.danger.text)}>Rejection reason</p>
                          <p className="mt-1 text-foreground/80">{signoff.rejectionReason}</p>
                        </div>
                      )}

                      {signoff.status === "ready" && (
                        <p className={cn("mt-2 inline-flex items-center gap-1.5 text-xs", TONE_CLASSES.signoff.text)}>
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                          Awaiting Business Owner approval
                        </p>
                      )}
                    </div>

                    <Button
                      variant="outline"
                      onClick={() =>
                        navigate(`/dashboard/pm-ba/signoff/${signoff.id}`)
                      }
                    >
                      <Eye className="h-4 w-4" aria-hidden />
                      View details
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        {totalPages > 1 && (
          <CardFooter className="justify-between gap-4 bg-transparent">
            <p className="tabular text-sm text-muted-foreground">
              Showing {Math.min((currentPage - 1) * limit + 1, totalCount)} to{" "}
              {Math.min(currentPage * limit, totalCount)} of {totalCount} signoffs
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Previous
              </Button>
              <span className="tabular px-2 text-sm text-muted-foreground">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </CardFooter>
        )}
      </Card>

      <InfoCard
        icon={CheckSquare}
        title="Sign-off workflow"
        description="Generate sign-off requests from completed checklists. Once generated, they're sent to Business Owners for final approval. You can view the AI-generated summary and track approval status here. If rejected, you'll need to address the issues and regenerate the sign-off."
      />
    </div>
  );
}
