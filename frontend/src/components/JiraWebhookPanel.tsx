import { useEffect, useState } from "react";
import { Check, Copy, Loader2, RefreshCw, Webhook } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";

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
  processed: "text-emerald-700 dark:text-emerald-400",
  ignored: "text-muted-foreground",
  stale: "text-muted-foreground",
  duplicate: "text-muted-foreground",
  rejected: "text-rose-700 dark:text-rose-400",
  failed: "text-rose-700 dark:text-rose-400",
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
      <code className="flex-1 min-w-0 truncate rounded-md border bg-muted px-3 py-2 text-xs" title={value}>{value}</code>
      <Button type="button" size="sm" variant="outline" onClick={copy} aria-label={`Copy ${label}`}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getJiraWebhookStatus();
      setStatus(res.data);
    } catch (err: any) {
      setError(err.message || "Couldn't load webhook status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const counts = status?.last24h;
  const problems = counts ? counts.rejected + counts.failed : 0;

  return (
    <Card>
      <CardHeader className="pb-4 flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Webhook className="h-4 w-4 text-primary" /> Jira webhook
        </CardTitle>
        <Button size="sm" variant="ghost" onClick={load} disabled={loading} aria-label="Refresh webhook status">
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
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
              <p className="text-sm font-medium">Last delivery</p>
              {status.lastDelivery ? (
                <div className="text-sm space-y-0.5">
                  <p>
                    <span className={outcomeTone[status.lastDelivery.outcome]}>{outcomeLabel[status.lastDelivery.outcome]}</span>
                    {status.lastDelivery.issueKey && (
                      <>
                        {" for "}
                        <span className="font-medium">{status.lastDelivery.issueKey}</span>
                      </>
                    )}
                  </p>
                  <p className="text-muted-foreground">{new Date(status.lastDelivery.receivedAt).toLocaleString()}</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No deliveries yet. Follow the steps to connect Jira.</p>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Last 24 hours</p>
              <p className="text-sm">
                <span className="tabular-nums font-medium">{counts?.processed ?? 0}</span> applied,{" "}
                <span className="tabular-nums">{(counts?.ignored ?? 0) + (counts?.stale ?? 0) + (counts?.duplicate ?? 0)}</span> skipped
                {problems > 0 && (
                  <>
                    , <span className="tabular-nums text-rose-700 dark:text-rose-400 font-medium">{problems} failed or rejected</span>
                  </>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                A safety-net check also runs every {status ? Math.round(status.pollIntervalMinutes / 60) : 6} hours.
              </p>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <p className="text-sm font-medium">Connect Jira</p>
          <ol className="list-decimal pl-5 space-y-3 text-sm">
            <li>In Jira, open <strong>Settings → System → WebHooks</strong> and choose <strong>Create a WebHook</strong>.</li>
            <li className="space-y-1.5">
              <span>Paste this URL:</span>
              <CopyField label="webhook URL" value={webhookUrl} />
            </li>
            <li>In <strong>Secret</strong>, enter the same value as <code>JIRA_WEBHOOK_SECRET</code> on the server.</li>
            {status?.jql && (
              <li className="space-y-1.5">
                <span>Under <strong>Events</strong>, add this JQL so only UAT issues are sent:</span>
                <CopyField label="JQL filter" value={status.jql} />
              </li>
            )}
            <li>Tick <strong>Issue: updated</strong> and <strong>Issue: deleted</strong>, then save.</li>
            <li>Change the status of a UAT issue in Jira and refresh this panel: the delivery should show as Applied.</li>
          </ol>
        </div>
      </CardContent>
    </Card>
  );
}
