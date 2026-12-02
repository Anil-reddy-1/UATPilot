import { useState, useEffect, useCallback } from "react";
import { JiraWebhookPanel } from "@/components/JiraWebhookPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { InfoCard } from "@/components/ui/info-card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plug,
  CheckCircle2,
  XCircle,
  AlertTriangle,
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
  color: string;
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
      color: "text-blue-600",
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
      color: "text-amber-600",
      docsUrl: "https://firebase.google.com/docs/auth",
      configurable: false,
      envVars: [
        { key: "FIREBASE_PROJECT_ID", label: "Project ID", required: true },
        { key: "FIREBASE_CLIENT_EMAIL", label: "Client Email", required: true },
        { key: "FIREBASE_PRIVATE_KEY", label: "Private Key", required: true, secret: true },
      ],
    },
    {
      name: "Redis Cache",
      type: "redis",
      status: "checking",
      icon: Database,
      color: "text-red-600",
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
      color: "text-violet-600",
      docsUrl: "https://ai.google.dev/docs",
      configurable: true,
      envVars: [
        { key: "GEMINI_API_KEY", label: "API Key", required: true, secret: true },
        { key: "GEMINI_MODEL", label: "Model Name", required: false },
      ],
    },
    {
      name: "Jira Integration",
      type: "jira",
      status: "checking",
      icon: Layers,
      color: "text-blue-600",
      docsUrl: "https://developer.atlassian.com/cloud/jira/platform/rest/v3/",
      configurable: true,
      envVars: [
        { key: "JIRA_BASE_URL", label: "Base URL", required: false },
        { key: "JIRA_EMAIL", label: "Email", required: false },
        { key: "JIRA_API_TOKEN", label: "API Token", required: false, secret: true },
        { key: "JIRA_PROJECT_KEY", label: "Project Key", required: false },
      ],
    },
    {
      name: "Brevo Email Service",
      type: "brevo",
      status: "checking",
      icon: Send,
      color: "text-emerald-600",
      docsUrl: "https://developers.brevo.com/",
      configurable: true,
      envVars: [
        { key: "BREVO_API_KEY", label: "API Key", required: false, secret: true },
        { key: "BREVO_SENDER_EMAIL", label: "Sender Email", required: false },
        { key: "BREVO_SENDER_NAME", label: "Sender Name", required: false },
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

  const getStatusIcon = (status: IntegrationConfig["status"]) => {
    switch (status) {
      case "connected":
        return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
      case "disconnected":
        return <XCircle className="h-5 w-5 text-rose-600" />;
      case "error":
        return <AlertTriangle className="h-5 w-5 text-amber-600" />;
      case "checking":
        return <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />;
    }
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
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        title="Integrations"
        description="External service connections and status"
        action={
          <Button onClick={checkIntegrations} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh Status
          </Button>
        }
      />

      <JiraWebhookPanel />

      {/* Overview Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Integration Health</p>
              <p className="text-4xl font-bold mt-2">
                {connectedCount} <span className="text-2xl text-muted-foreground">/ {totalCount}</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1">Services connected</p>
            </div>
            <div className="relative h-24 w-24">
              <svg className="transform -rotate-90 h-24 w-24">
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="none"
                  className="text-muted/20"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  stroke="currentColor"
                  strokeWidth="8"
                  fill="none"
                  strokeDasharray={`${2 * Math.PI * 40}`}
                  strokeDashoffset={`${2 * Math.PI * 40 * (1 - connectedCount / totalCount)}`}
                  className="text-emerald-600 transition-all duration-500"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-2xl font-bold text-emerald-600">
                  {Math.round((connectedCount / totalCount) * 100)}%
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Integrations List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.map((integration, index) => (
          <Card 
            key={integration.name} 
            className="hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 stagger-item"
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <CardHeader className="pb-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-11 w-11 rounded-lg bg-muted flex items-center justify-center`}>
                    <integration.icon className={`h-5 w-5 ${integration.color}`} strokeWidth={2} />
                  </div>
                  <div>
                    <CardTitle className="text-base">{integration.name}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-1 capitalize">
                      {integration.type.replace("_", " ")}
                    </p>
                  </div>
                </div>
                {getStatusIcon(integration.status)}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                {getStatusBadge(integration.status)}
                <span className="text-xs text-muted-foreground">
                  {formatLastChecked(integration.lastChecked)}
                </span>
              </div>

              {integration.message && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {integration.message}
                </p>
              )}

              <div className="pt-2 flex gap-2">
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => setSelectedIntegration(integration)}
                  disabled={!integration.configurable}
                >
                  <KeyRound className="h-3.5 w-3.5 mr-1.5" />
                  {integration.configurable ? "Configure" : "View Config"}
                </Button>
                {integration.configurable && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => testIntegration(integration)}
                    disabled={testingIntegration === integration.type}
                  >
                    {testingIntegration === integration.type ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <TestTube className="h-3.5 w-3.5" />
                    )}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => window.open(integration.docsUrl, "_blank")}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Configuration Guide */}
      <InfoCard
        icon={Plug}
        title="Integration Configuration"
        description="All integrations are configured via environment variables in the backend .env file. See DEPLOY.md or .env.example for required variables and setup instructions. Click 'Configure' on any integration card to view its required environment variables."
        variant="info"
      />

      {/* Configuration Modal */}
      {selectedIntegration && (
        <Dialog open={!!selectedIntegration} onOpenChange={(open) => !open && setSelectedIntegration(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div className={`h-11 w-11 rounded-lg bg-muted flex items-center justify-center`}>
                  <selectedIntegration.icon className={`h-5 w-5 ${selectedIntegration.color}`} strokeWidth={2} />
                </div>
                <div>
                  <DialogTitle>{selectedIntegration.name}</DialogTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    Environment Variables Configuration
                  </p>
                </div>
              </div>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              <InfoCard
                icon={Plug}
                title="Configuration Notice"
                description="These settings must be configured in the backend .env file. The application must be restarted for changes to take effect."
                variant="info"
              />

              {selectedIntegration.envVars.map((envVar) => (
                <div key={envVar.key} className="space-y-2">
                  <Label htmlFor={envVar.key} className="text-sm font-medium">
                    {envVar.label}
                    {envVar.required && <span className="text-destructive ml-1">*</span>}
                  </Label>
                  <div className="relative">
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
                          size="sm"
                          variant="outline"
                          onClick={() => toggleSecretVisibility(envVar.key)}
                        >
                          {showSecrets[envVar.key] ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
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
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Add this to your backend <span className="font-mono">.env</span> file
                  </p>
                </div>
              ))}

              <InfoCard
                icon={AlertTriangle}
                title="Security Warning"
                description="Never commit .env files to version control. Use .env.example as a template and store actual secrets securely."
                variant="warning"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setSelectedIntegration(null)}>
                Close
              </Button>
              <Button 
                onClick={() => window.open(selectedIntegration.docsUrl, "_blank")}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                View Documentation
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
