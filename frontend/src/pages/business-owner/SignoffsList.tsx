import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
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
} from "lucide-react";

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
    releaseName: string;
    brd?: {
      title: string;
    };
  };
  decider?: {
    email: string;
    displayName: string | null;
  } | null;
}

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  ready: {
    label: "Pending Review",
    color: "bg-amber-100 text-amber-700 border-amber-200",
    icon: Clock,
  },
  approved: {
    label: "Approved",
    color: "bg-emerald-100 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  rejected: {
    label: "Rejected",
    color: "bg-rose-100 text-rose-700 border-rose-200",
    icon: XCircle,
  },
};

export function SignoffsList() {
  const navigate = useNavigate();
  const [signoffs, setSignoffs] = useState<Signoff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const fetchSignoffs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.getSignoffs();
      setSignoffs(response.data || []);
    } catch (error) {
      setError(errorMessage(error, "Failed to fetch signoffs"));
    } finally {
      setLoading(false);
    }
  }, []);

  // Loads start a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(fetchSignoffs);
  }, [fetchSignoffs]);

  const clearFilters = () => {
    setStatusFilter("all");
    setSearchQuery("");
  };

  const filteredSignoffs = signoffs.filter((signoff) => {
    if (statusFilter !== "all" && signoff.status !== statusFilter) return false;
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
    total: signoffs.length,
    ready: signoffs.filter((s) => s.status === "ready").length,
    approved: signoffs.filter((s) => s.status === "approved").length,
    rejected: signoffs.filter((s) => s.status === "rejected").length,
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Sign-Off Requests</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review and approve UAT completion sign-offs
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total", value: stats.total, filter: "all", icon: CheckSquare, color: "text-slate-600", bg: "bg-slate-50" },
          { label: "Pending", value: stats.ready, filter: "ready", icon: Clock, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Approved", value: stats.approved, filter: "approved", icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Rejected", value: stats.rejected, filter: "rejected", icon: XCircle, color: "text-rose-600", bg: "bg-rose-50" },
        ].map((stat) => (
          <Card
            key={stat.filter}
            className={`cursor-pointer transition-all ${statusFilter === stat.filter ? "ring-2 ring-primary" : ""}`}
            onClick={() => setStatusFilter(stat.filter)}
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

            {/* Decision Filter */}
            <div className="w-full sm:w-48">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Signoffs</SelectItem>
                  <SelectItem value="ready">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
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
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-4 pb-4">
            <p className="text-sm text-amber-700">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Signoffs List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-primary" />
            Sign-Off Requests ({filteredSignoffs.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading signoffs…</p>
            </div>
          ) : filteredSignoffs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <CheckSquare className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No sign-off requests</p>
              <p className="text-xs mt-1">
                {searchQuery || statusFilter !== "all"
                  ? "Try adjusting your filters"
                  : "Sign-off requests will appear here once PM/BA generates them"}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSignoffs.map((signoff) => {
                const config = statusConfig[signoff.status];
                return (
                  <div
                    key={signoff.id}
                    className="border rounded-lg p-4 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-semibold text-lg">
                            {signoff.checklist?.releaseName || "Unknown Release"}
                          </h3>
                          <Badge variant="secondary" className={config.color}>
                            <config.icon className="h-3 w-3 mr-1" />
                            {config.label}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3">
                          <div className="flex items-center gap-1.5">
                            <FileText className="h-3.5 w-3.5" />
                            <span>{signoff.checklist?.brd?.title || "Unknown BRD"}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5" />
                            <span className="text-xs">Created {formatDate(signoff.createdAt)}</span>
                          </div>
                        </div>

                        {signoff.status !== "ready" && signoff.decidedAt && (
                          <div className="text-sm text-muted-foreground mb-2">
                            <span className="font-medium">
                              {signoff.status === "approved" ? "Approved" : "Rejected"}
                            </span>{" "}
                            by {signoff.decider?.email || "Unknown"} on{" "}
                            {formatDate(signoff.decidedAt)}
                          </div>
                        )}

                        {signoff.rejectionReason && (
                          <div className="mt-2 p-3 bg-rose-50 border border-rose-200 rounded text-sm">
                            <p className="font-medium text-rose-900">Rejection Reason:</p>
                            <p className="text-rose-700 mt-1">{signoff.rejectionReason}</p>
                          </div>
                        )}
                      </div>

                      <Button
                        onClick={() =>
                          navigate(`/dashboard/business-owner/signoff/${signoff.id}`)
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

      {/* Info Note */}
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <CheckSquare className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium">Sign-Off Process</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                Sign-off requests are generated by PM/BA when all UAT checklist items are completed
                and all issues are resolved. As a Business Owner, you review the AI-generated
                summary and make the final approval or rejection decision. All decisions are
                recorded in the audit log.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
