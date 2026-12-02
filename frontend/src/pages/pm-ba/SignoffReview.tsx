import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { ArrowLeft, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/errors";
import { usePageTitle } from "@/context/PageTitleContext";

interface Signoff {
  id: string;
  checklistId: string;
  generatedByModel: string;
  summaryText: string;
  completionStats: {
    total: number;
    completed: number;
    notCompleted: number;
  };
  issueStats: {
    total: number;
    open: number;
    assigned: number;
    resolved: number;
    closed: number;
    resolvedIssues?: Array<{
      description: string;
      severity: string;
      status: string;
    }>;
  };
  status: "draft" | "ready" | "approved" | "rejected";
  decidedBy: string | null;
  decidedAt: string | null;
  rejectionReason: string | null;
  cancelledReason?: string | null;
  createdAt: string;
  decider?: {
    id: string;
    email: string;
    displayName: string | null;
  } | null;
  checklist?: {
    id: string;
    releaseName: string;
    status: string;
    brdId: string;
  };
}

export function SignoffReview() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  
  const [signoff, setSignoff] = useState<Signoff | null>(null);
  usePageTitle(signoff?.checklist?.releaseName ? `Sign-off: ${signoff.checklist.releaseName}` : null);
  // Spinner while the sign-off for the current route id hasn't arrived yet, and
  // while it's being re-fetched after a decision.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const loading = loadedId !== (id ?? null) || refreshing;
  const [error, setError] = useState("");
  
  // Decision state
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    api
      .getSignoff(id)
      .then((response) => {
        if (!cancelled) setSignoff(response.data);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load sign-off"));
      })
      .finally(() => {
        if (!cancelled) setLoadedId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const fetchSignoff = async () => {
    if (!id) return;
    try {
      setRefreshing(true);
      const response = await api.getSignoff(id);
      setSignoff(response.data);
    } catch (err) {
      setError(errorMessage(err, "Failed to load sign-off"));
    } finally {
      setRefreshing(false);
    }
  };

  const handleApprove = async () => {
    if (!confirm("Approve this sign-off? This will mark the UAT as complete and approved for release.")) {
      return;
    }

    setSubmitting(true);
    try {
      await api.decideSignoff(signoff!.id, "approved");
      setNotice({ tone: "success", text: "Sign-off approved. The checklist is now locked." });
      await fetchSignoff(); // Refresh to show updated status
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't approve: ${errorMessage(error, "unexpected error")}` });
      await fetchSignoff();
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      setNotice({ tone: "error", text: "Add a reason so the project manager knows what to fix." });
      return;
    }

    setSubmitting(true);
    try {
      await api.decideSignoff(signoff!.id, "rejected", rejectionReason.trim());
      setNotice({ tone: "success", text: "Sign-off rejected. The checklist is back in testing for rework." });
      setShowRejectModal(false);
      await fetchSignoff(); // Refresh to show updated status
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't reject: ${errorMessage(error, "unexpected error")}` });
    } finally {
      setSubmitting(false);
    }
  };

  const canMakeDecision = () => {
    // BR-002: Only business_owner can approve/reject
    return profile?.role === "business_owner" && signoff?.status === "ready";
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin mb-2" aria-hidden />
        <p className="text-sm">Loading sign-off…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-4">
        <Notice tone="error">{error}</Notice>
        <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Go back
        </Button>
      </div>
    );
  }

  if (!signoff) {
    return null;
  }

  const isBusinessOwner = profile?.role === "business_owner";
  const deciderName = signoff.decider?.displayName || signoff.decider?.email || "Business Owner";
  const decidedOn = signoff.decidedAt ? new Date(signoff.decidedAt).toLocaleString() : "N/A";
  const { completed, total, notCompleted } = signoff.completionStats;
  const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const outstandingIssues = signoff.issueStats.open + signoff.issueStats.assigned;

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {notice && <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>{notice.text}</Notice>}
      {signoff.status === "draft" && signoff.cancelledReason && (
        <Notice tone="error">
          This sign-off was withdrawn: {signoff.cancelledReason}. A new summary will be generated once every item passes again.
        </Notice>
      )}

      <PageHeader
        title="UAT sign-off review"
        description={signoff.checklist?.releaseName || "Release"}
        action={
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Go back
          </Button>
        }
      />

      {/* Decision outcome */}
      {signoff.status === "approved" && (
        <Card>
          <CardContent className="flex items-start gap-4">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", TONE_CLASSES.success.soft)}>
              <CheckCircle2 className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-foreground">Sign-off approved</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Approved by {deciderName} on {decidedOn}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {signoff.status === "rejected" && (
        <Card>
          <CardContent className="flex items-start gap-4">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", TONE_CLASSES.danger.soft)}>
              <XCircle className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold text-foreground">Sign-off rejected</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Rejected by {deciderName} on {decidedOn}
              </p>
              <div className="mt-3 rounded-lg bg-muted/50 p-3">
                <p className={cn("text-xs font-medium", TONE_CLASSES.danger.text)}>Rejection reason</p>
                <p className="mt-1 text-sm leading-relaxed text-foreground">
                  {signoff.rejectionReason || "No reason provided"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* AI summary */}
      <Card>
        <CardHeader>
          <CardTitle>Executive summary</CardTitle>
          <CardAction>
            <StatusBadge status={signoff.status} />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="max-w-prose text-[15px] leading-7 text-foreground">{signoff.summaryText}</p>
          <p className="text-xs text-muted-foreground">
            Generated by {signoff.generatedByModel} on {new Date(signoff.createdAt).toLocaleString()}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Completion statistics */}
        <Card>
          <CardHeader>
            <CardTitle>Checklist completion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-baseline gap-2">
              <span className="tabular text-2xl font-semibold tracking-tight text-foreground">{completed}</span>
              <span className="text-sm text-muted-foreground">
                of <span className="tabular">{total}</span> items completed
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700/60"
              role="progressbar"
              aria-label="Items completed"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completionPct}
            >
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${completionPct}%` }} />
            </div>
            {notCompleted > 0 && (
              <Notice tone="warning">
                <strong className="font-medium">Warning:</strong> {notCompleted} item(s) were not completed when this sign-off was generated.
              </Notice>
            )}
          </CardContent>
        </Card>

        {/* Issue statistics */}
        <Card>
          <CardHeader>
            <CardTitle>Issue statistics</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {[
                { label: "Total issues", value: signoff.issueStats.total, tone: null },
                { label: "Resolved", value: signoff.issueStats.resolved, tone: TONE_CLASSES.success.text },
                { label: "Closed", value: signoff.issueStats.closed, tone: TONE_CLASSES.success.text },
                { label: "Outstanding", value: outstandingIssues, tone: outstandingIssues > 0 ? TONE_CLASSES.danger.text : null },
              ].map((s) => (
                <div key={s.label}>
                  <dt className="text-sm text-muted-foreground">{s.label}</dt>
                  <dd className={cn("tabular mt-1 text-2xl font-semibold tracking-tight", s.tone ?? "text-foreground")}>
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      {signoff.issueStats.resolvedIssues && signoff.issueStats.resolvedIssues.length > 0 && (
        <Card className="gap-0">
          <CardHeader className="border-b">
            <CardTitle>Resolved issues during UAT</CardTitle>
          </CardHeader>
          <ul className="-mb-(--card-spacing) divide-y">
            {signoff.issueStats.resolvedIssues.map((issue, index) => (
              <li key={index} className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm">
                <StatusBadge status={issue.severity} />
                <StatusBadge status={issue.status} />
                <span className="min-w-0 flex-1 text-foreground">{issue.description}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Decision controls (BR-002: business_owner ONLY) */}
      {canMakeDecision() && (
        <Card className="border-primary/30 ring-1 ring-primary/10">
          <CardHeader>
            <CardTitle>Business owner decision required</CardTitle>
            <CardDescription>
              As the business owner, you have the sole authority to approve or reject this sign-off.
              Your decision is final and will be recorded in the audit log.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              size="lg"
              className="h-10 sm:flex-1"
              onClick={handleApprove}
              disabled={submitting}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden />
              )}
              {submitting ? "Processing..." : "Approve sign-off"}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="h-10 border-destructive/40 text-destructive hover:bg-destructive/5 hover:text-destructive sm:flex-1"
              onClick={() => setShowRejectModal(true)}
              disabled={submitting}
            >
              <XCircle className="h-4 w-4" aria-hidden />
              Reject sign-off
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Read-only message for non-business-owner */}
      {!isBusinessOwner && signoff.status === "ready" && (
        <Card>
          <CardContent className="flex items-start gap-3">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", TONE_CLASSES.signoff.dot)} aria-hidden />
            <div className="text-sm">
              <p className="font-medium text-foreground">Awaiting business owner approval</p>
              <p className="mt-0.5 text-muted-foreground">
                Only the business_owner role can approve or reject this sign-off.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Rejection dialog */}
      <Dialog
        open={showRejectModal}
        onOpenChange={(open) => {
          if (!submitting) setShowRejectModal(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reject sign-off</DialogTitle>
            <DialogDescription>
              You are about to reject this sign-off. The checklist will be set back to "active" status for rework.{" "}
              <strong className="font-medium text-foreground">A rejection reason is required for accountability.</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="rejection-reason">
              Rejection reason <span className="text-destructive" aria-hidden>*</span>
            </Label>
            <Textarea
              id="rejection-reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain why this sign-off is being rejected..."
              rows={5}
              className="resize-y"
              disabled={submitting}
              required
              aria-required="true"
            />
            <p className="tabular text-xs text-muted-foreground">
              {rejectionReason.trim().length} characters
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRejectModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleReject}
              disabled={submitting || !rejectionReason.trim()}
            >
              {submitting ? "Rejecting..." : "Confirm rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
