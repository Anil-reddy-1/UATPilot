import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, RefreshCw, Webhook } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { errorMessage } from "@/lib/errors";
import { TONE_CLASSES } from "@/lib/status";

type Outcome = "processed" | "ignored" | "stale" | "duplicate" | "rejected" | "failed";

interface WebhookStatus {
  secretConfigured: boolean;
  pollIntervalMinutes: number;
  jql?: string;
  lastDelivery: { event: string | null; issueKey: string | null; outcome: Outcome; receivedAt: string } | null;
  last24h: Record<Outcome, number>;
}

const outcomeLabel: Record<Outcome, string> = {
  processed: "Applied",
  ignored: "Ignored (not a UAT issue)",
  stale: "Skipped (older update)",
  duplicate: "Duplicate retry",
  rejected: "Rejected (bad signature)",
  failed: "Failed (Jira will retry)",
};

const outcomeTone: Record<Outcome, string> = {
  processed: TONE_CLASSES.success.text,
  ignored: "text-muted-foreground",
  stale: "text-muted-foreground",
  duplicate: "text-muted-foreground",
  rejected: TONE_CLASSES.danger.text,
  failed: TONE_CLASSES.danger.text,
};

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the value is still selectable */
    }
  };
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border bg-muted/60 px-3 py-2 font-mono text-xs" title={value}>{value}</code>
      <Button type="button" size="sm" variant="outline" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      </Button>
    </div>
  );
}

/**
 * Jira webhook setup and health: the URL to paste into Jira, whether the
 * secret is set, and what recent deliveries did.
 */
export function JiraWebhookPanel() {
  const [status, setStatus] = useState<WebhookStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const webhookUrl = `${window.location.origin}/api/v1/webhooks/jira`;

  // Sets state only after the request settles, so it can run from an effect.
  const fetchStatus = useCallback(
    () =>
      api
        .getJiraWebhookStatus()
        .then((res) => {
          setStatus(res.data);
          setError("");
        })
        .catch((err) => setError(errorMessage(err, "Couldn't load webhook status.")))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const refresh = () => {
    setLoading(true);
    setError("");
    fetchStatus();
  };

  const counts = status?.last24h;
  const problems = counts ? counts.rejected + counts.failed : 0;

  return (
    <Card>
      <CardHeader className="pb-4 flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-[15px] font-semibold">
          <Webhook className="h-4 w-4 text-primary" aria-hidden /> Jira webhook
        </CardTitle>
        <Button size="sm" variant="ghost" onClick={refresh} disabled={loading} aria-label="Refresh webhook status">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden />}
        </Button>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && <Notice tone="error">{error}</Notice>}

        {status && !status.secretConfigured && (
          <Notice tone="warning">
            The webhook is switched off until <code>JIRA_WEBHOOK_SECRET</code> is set on the server. Until then, issue
            statuses are only checked every {Math.round(status.pollIntervalMinutes / 60)} hours.
          </Notice>
        )}

        {status && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Last delivery</p>
              {status.lastDelivery ? (
                <div className="text-sm space-y-0.5">
                  <p>
                    <span className={outcomeTone[status.lastDelivery.outcome]}>{outcomeLabel[status.lastDelivery.outcome]}</span>
                    {status.lastDelivery.issueKey && (
                      <>
                        {" for "}
                        <span className="font-medium text-foreground">{status.lastDelivery.issueKey}</span>
                      </>
                    )}
                  </p>
                  <p className="tabular text-xs text-muted-foreground">{new Date(status.lastDelivery.receivedAt).toLocaleString()}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No deliveries yet.</p>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Last 24 hours</p>
              <p className="text-sm">
                <span className="tabular font-medium">{counts?.processed ?? 0}</span> applied,{" "}
                <span className="tabular">{(counts?.ignored ?? 0) + (counts?.stale ?? 0) + (counts?.duplicate ?? 0)}</span> skipped
                {problems > 0 && (
                  <>
                    , <span className={`tabular font-medium ${TONE_CLASSES.danger.text}`}>{problems} failed or rejected</span>
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                A safety-net check also runs every {status ? Math.round(status.pollIntervalMinutes / 60) : 6} hours.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Webhook URL</p>
            <CopyField label="webhook URL" value={webhookUrl} />
          </div>
          {status?.jql && (
            <div className="space-y-1.5">
              <p className="text-sm font-medium text-foreground">JQL filter</p>
              <CopyField label="JQL filter" value={status.jql} />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
