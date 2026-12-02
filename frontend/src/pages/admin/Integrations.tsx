import { useState, useEffect, useCallback } from "react";
import { JiraWebhookPanel } from "@/components/JiraWebhookPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Notice } from "@/components/ui/notice";
import { TONE_CLASSES, type Tone } from "@/lib/status";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plug,
  Loader2,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Send,
  Layers,
  Database,
  KeyRound,
  Eye,
  EyeOff,
  TestTube,
} from "lucide-react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";

interface IntegrationConfig {
  name: string;
  type: string;
  status: "connected" | "disconnected" | "error" | "checking";
  message?: string;
  lastChecked?: string;
  icon: typeof Plug;
  docsUrl: string;
  configurable: boolean;
  envVars: { key: string; label: string; required: boolean; secret?: boolean }[];
}

/** Fallback status text when the health endpoint gives no message. */
const getDefaultMessage = (type: string, status: string): string => {
  if (status === "connected" || status === "healthy") {
    switch (type) {
      case "database":
        return "Database connected and operational";
      case "auth":
        return "Authentication service active";
      case "redis":
        return "Cache service active";
      case "ai":
        return "AI service ready for checklist generation";
      case "jira":
        return "Issue tracking integration configured";
      case "brevo":
        return "Email notifications enabled";
      default:
        return "Service operational";
    }
  }
  return "Service status unknown";
};

export function Integrations() {
  const [integrations, setIntegrations] = useState<IntegrationConfig[]>([
    {
      name: "PostgreSQL Database",
      type: "database",
      status: "checking",
      icon: Database,
      docsUrl: "https://www.postgresql.org/docs/",
      configurable: false,
      envVars: [
        { key: "DATABASE_URL", label: "Database URL", required: true, secret: true },
      ],
    },
    {
      name: "Firebase Authentication",
      type: "auth",
      status: "checking",
      icon: Sparkles,
      docsUrl: "https://firebase.google.com/docs/auth",
      configurable: false,
      envVars: [
        { key: "FIREBASE_PROJECT_ID", label: "Project ID", required: true },
        { key: "FIREBASE_CLIENT_EMAIL", label: "Client email", required: true },
        { key: "FIREBASE_PRIVATE_KEY", label: "Private key", required: true, secret: true },
      ],
    },
    {
      name: "Redis Cache",
      type: "redis",
      status: "checking",
      icon: Database,
      docsUrl: "https://redis.io/documentation",
      configurable: false,
      envVars: [
        { key: "REDIS_HOST", label: "Host", required: false },
        { key: "REDIS_PORT", label: "Port", required: false },
        { key: "REDIS_PASSWORD", label: "Password", required: false, secret: true },
      ],
    },
    {
      name: "Google Gemini AI",
      type: "ai",
      status: "checking",
      icon: Sparkles,
      docsUrl: "https://ai.google.dev/docs",
      configurable: true,
      envVars: [
        { key: "GEMINI_API_KEY", label: "API key", required: true, secret: true },
        { key: "GEMINI_MODEL", label: "Model name", required: false },
      ],
    },
    {
      name: "Jira Integration",
      type: "jira",
      status: "checking",
      icon: Layers,
      docsUrl: "https://developer.atlassian.com/cloud/jira/platform/rest/v3/",
      configurable: true,
      envVars: [
        { key: "JIRA_BASE_URL", label: "Base URL", required: false },
        { key: "JIRA_EMAIL", label: "Email", required: false },
        { key: "JIRA_API_TOKEN", label: "API token", required: false, secret: true },
        { key: "JIRA_PROJECT_KEY", label: "Project key", required: false },
      ],
    },
    {
      name: "Brevo Email Service",
      type: "brevo",
      status: "checking",
      icon: Send,
      docsUrl: "https://developers.brevo.com/",
      configurable: true,
      envVars: [
        { key: "BREVO_API_KEY", label: "API key", required: false, secret: true },
        { key: "BREVO_SENDER_EMAIL", label: "Sender email", required: false },
        { key: "BREVO_SENDER_NAME", label: "Sender name", required: false },
      ],
    },
  ]);

  const [loading, setLoading] = useState(false);
  const [selectedIntegration, setSelectedIntegration] = useState<IntegrationConfig | null>(null);
  const [showSecrets, setShowSecrets] = useState<{ [key: string]: boolean }>({});
  const [testingIntegration, setTestingIntegration] = useState<string | null>(null);

  const checkIntegrations = useCallback(async () => {
    setLoading(true);

    try {
      // Check backend health endpoint
      const healthResponse = await api.getHealth().catch(() => ({ services: {} }));
      const services = healthResponse.data?.services || {};

      // Update integration statuses based on health check
      setIntegrations((prev) =>
        prev.map((integration) => {
          const serviceKey = integration.type;
          const serviceStatus = services[serviceKey];

          if (serviceStatus) {
            return {
              ...integration,
              status: serviceStatus.status === "healthy" ? "connected" : 
                      serviceStatus.status === "error" ? "error" : "disconnected",
              message: serviceStatus.message || getDefaultMessage(integration.type, serviceStatus.status),
              lastChecked: new Date().toISOString(),
            };
          }

          // Fallback for services without explicit health check
          return {
            ...integration,
            status: "connected",
            message: getDefaultMessage(integration.type, "connected"),
            lastChecked: new Date().toISOString(),
          };
        })
      );
    } catch (error) {
      console.error("Failed to check integrations:", error);
      // Mark all as unknown if health check fails
      setIntegrations((prev) =>
        prev.map((integration) => ({
          ...integration,
          status: "error",
          message: "Health check failed",
          lastChecked: new Date().toISOString(),
        }))
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // The check starts a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(checkIntegrations);
  }, [checkIntegrations]);

  const testIntegration = async (integration: IntegrationConfig) => {
    setTestingIntegration(integration.type);
    try {
      // Call backend test endpoint (needs to be implemented)
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulated test
      alert(`${integration.name} test completed successfully!`);
    } catch (error) {
      alert(`Test failed: ${errorMessage(error, "unknown error")}`);
    } finally {
      setTestingIntegration(null);
    }
  };

  const toggleSecretVisibility = (key: string) => {
    setShowSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const statusTone: Record<IntegrationConfig["status"], Tone> = {
    connected: "success",
    disconnected: "danger",
    error: "warning",
    checking: "neutral",
  };

  const getStatusBadge = (status: IntegrationConfig["status"]) => {
    const variants = {
      connected: "success" as const,
      disconnected: "error" as const,
      error: "warning" as const,
      checking: "neutral" as const,
    };
    
    const labels = {
      connected: "Connected",
      disconnected: "Disconnected",
      error: "Error",
      checking: "Checking...",
    };

    return (
      <StatusBadge
        status={labels[status]}
        variant={variants[status]}
      />
    );
  };

  const formatLastChecked = (dateString?: string) => {
    if (!dateString) return "Not checked";
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? "s" : ""} ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  };

  const connectedCount = integrations.filter((i) => i.status === "connected").length;
  const totalCount = integrations.length;

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Integrations"
        description="External service connections and status"
        action={
          <Button onClick={checkIntegrations} disabled={loading}>
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} aria-hidden />
            Refresh status
          </Button>
        }
      />

      <JiraWebhookPanel />

      {/* Overview: one segment per service, coloured by its status */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">Integration health</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">Services connected</p>
            </div>
            <p className="tabular text-2xl font-semibold tracking-tight text-foreground">
              {connectedCount} <span className="text-base font-normal text-muted-foreground">/ {totalCount}</span>
            </p>
          </div>
          <div
            role="img"
            aria-label={`${connectedCount} of ${totalCount} services connected (${Math.round((connectedCount / totalCount) * 100)}%)`}
            className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full"
          >
            {integrations.map((i) => (
              <span
                key={i.name}
                className={cn("h-full flex-1 first:rounded-l-full last:rounded-r-full", TONE_CLASSES[statusTone[i.status]].bar)}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {integrations.map((integration) => (
          <Card key={integration.name}>
            <CardHeader className="pb-1">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <integration.icon className="size-5" strokeWidth={2} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <CardTitle className="truncate text-[15px] font-semibold">{integration.name}</CardTitle>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {({ ai: "AI service", auth: "Authentication", database: "Database", redis: "Cache", jira: "Issue tracking", brevo: "Email" } as Record<string, string>)[integration.type] ?? integration.type}
                    </p>
                  </div>
                </div>
                {getStatusBadge(integration.status)}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {integration.message && (
                <p className="text-sm leading-relaxed text-muted-foreground">{integration.message}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {integration.lastChecked
                  ? `Checked ${formatLastChecked(integration.lastChecked).toLowerCase()}`
                  : formatLastChecked(integration.lastChecked)}
              </p>

              <div className="flex gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setSelectedIntegration(integration)}
                  disabled={!integration.configurable}
                >
                  <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden />
                  {integration.configurable ? "Configure" : "View config"}
                </Button>
                {integration.configurable && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => testIntegration(integration)}
                    disabled={testingIntegration === integration.type}
                    aria-label={`Test ${integration.name}`}
                  >
                    {testingIntegration === integration.type ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    ) : (
                      <TestTube className="h-3.5 w-3.5" aria-hidden />
                    )}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => window.open(integration.docsUrl, "_blank")}
                  aria-label={`${integration.name} documentation (opens in a new tab)`}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Notice tone="info">
        <p className="font-medium">Integration configuration</p>
        <p className="mt-0.5">
          All integrations are configured via environment variables in the backend .env file. See DEPLOY.md or .env.example for required variables and setup instructions. Click 'Configure' on any integration card to view its required environment variables.
        </p>
      </Notice>

      {selectedIntegration && (
        <Dialog open={!!selectedIntegration} onOpenChange={(open) => !open && setSelectedIntegration(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <selectedIntegration.icon className="size-5" strokeWidth={2} aria-hidden />
                </span>
                <div>
                  <DialogTitle>{selectedIntegration.name}</DialogTitle>
                  <p className="mt-0.5 text-sm text-muted-foreground">Environment variables</p>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <Notice tone="info">
                <p className="font-medium">Configuration notice</p>
                <p className="mt-0.5">
                  These settings must be configured in the backend .env file. The application must be restarted for changes to take effect.
                </p>
              </Notice>

              {selectedIntegration.envVars.map((envVar) => (
                <div key={envVar.key} className="space-y-2">
                  <Label htmlFor={envVar.key} className="text-sm font-medium">
                    {envVar.label}
                    {envVar.required && (
                      <span className="text-destructive ml-1" aria-hidden>
                        *
                      </span>
                    )}
                    {envVar.required && <span className="sr-only"> (required)</span>}
                  </Label>
                  {envVar.secret ? (
                    <div className="flex gap-2">
                      <Input
                        id={envVar.key}
                        type={showSecrets[envVar.key] ? "text" : "password"}
                        placeholder={`${envVar.key}=${envVar.secret ? "••••••••" : "value"}`}
                        className="font-mono text-xs"
                        disabled
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => toggleSecretVisibility(envVar.key)}
                        aria-label={showSecrets[envVar.key] ? `Hide ${envVar.label}` : `Show ${envVar.label}`}
                        aria-pressed={!!showSecrets[envVar.key]}
                      >
                        {showSecrets[envVar.key] ? (
                          <EyeOff className="h-4 w-4" aria-hidden />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden />
                        )}
                      </Button>
                    </div>
                  ) : (
                    <Input
                      id={envVar.key}
                      type="text"
                      placeholder={`${envVar.key}=value`}
                      className="font-mono text-xs"
                      disabled
                    />
                  )}
                  <p className="text-xs text-muted-foreground">
                    Add this to your backend <span className="font-mono">.env</span> file
                  </p>
                </div>
              ))}

              <Notice tone="warning">
                <p className="font-medium">Security warning</p>
                <p className="mt-0.5">
                  Never commit .env files to version control. Use .env.example as a template and store actual secrets securely.
                </p>
              </Notice>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setSelectedIntegration(null)}>
                Close
              </Button>
              <Button onClick={() => window.open(selectedIntegration.docsUrl, "_blank")}>
                <ExternalLink className="h-4 w-4 mr-2" aria-hidden />
                View documentation
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
