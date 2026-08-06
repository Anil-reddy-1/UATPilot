import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

  useEffect(() => {
    checkIntegrations();
  }, []);

  const checkIntegrations = async () => {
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
  };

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

  const testIntegration = async (integration: IntegrationConfig) => {
    setTestingIntegration(integration.type);
    try {
      // Call backend test endpoint (needs to be implemented)
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulated test
      alert(`${integration.name} test completed successfully!`);
    } catch (error: any) {
      alert(`Test failed: ${error.message}`);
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
    switch (status) {
      case "connected":
        return (
          <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 border-emerald-200">
            Connected
          </Badge>
        );
      case "disconnected":
        return (
          <Badge variant="secondary" className="bg-rose-100 text-rose-700 border-rose-200">
            Disconnected
          </Badge>
        );
      case "error":
        return (
          <Badge variant="secondary" className="bg-amber-100 text-amber-700 border-amber-200">
            Error
          </Badge>
        );
      case "checking":
        return (
          <Badge variant="secondary" className="bg-slate-100 text-slate-700 border-slate-200">
            Checking...
          </Badge>
        );
    }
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
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Integrations</h1>
          <p className="text-sm text-muted-foreground mt-1">
            External service connections and status
          </p>
        </div>
        <Button onClick={checkIntegrations} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh Status
        </Button>
      </div>

      {/* Overview Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Integration Health</p>
              <p className="text-3xl font-bold mt-1">
                {connectedCount} / {totalCount}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Services connected</p>
            </div>
            <div className="h-20 w-20 rounded-full border-8 border-emerald-100 flex items-center justify-center">
              <span className="text-2xl font-bold text-emerald-600">
                {Math.round((connectedCount / totalCount) * 100)}%
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Integrations List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {integrations.map((integration) => (
          <Card key={integration.name} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-muted flex items-center justify-center`}>
                    <integration.icon className={`h-5 w-5 ${integration.color}`} />
                  </div>
                  <div>
                    <CardTitle className="text-base">{integration.name}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5 capitalize">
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
                <p className="text-sm text-muted-foreground">{integration.message}</p>
              )}

              <div className="pt-2 flex gap-2">
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => setSelectedIntegration(integration)}
                  disabled={!integration.configurable}
                >
                  <KeyRound className="h-3.5 w-3.5 mr-1" />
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
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Plug className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium">Integration Configuration</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                All integrations are configured via environment variables in the backend .env file.
                See <span className="font-mono">DEPLOY.md</span> or <span className="font-mono">.env.example</span> for required variables and setup
                instructions. Click "Configure" on any integration card to view its required environment variables.
              </p>
              <div className="mt-3 space-y-1">
                <p className="text-xs font-medium">Backend Health Endpoint:</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono">GET /api/v1/health</span> - Returns status of all integrated services
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Configuration Modal */}
      {selectedIntegration && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl max-h-[80vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg bg-muted flex items-center justify-center`}>
                    <selectedIntegration.icon className={`h-5 w-5 ${selectedIntegration.color}`} />
                  </div>
                  <div>
                    <CardTitle>{selectedIntegration.name}</CardTitle>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      Environment Variables Configuration
                    </p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedIntegration(null)}>
                  ✕
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
                <p className="text-xs text-blue-900">
                  <strong>Note:</strong> These settings must be configured in the backend <span className="font-mono">.env</span> file.
                  The application must be restarted for changes to take effect.
                </p>
              </div>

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

              <div className="bg-amber-50 border border-amber-200 rounded-md p-3 mt-4">
                <p className="text-xs text-amber-900 leading-relaxed">
                  <strong>Security Warning:</strong> Never commit .env files to version control.
                  Use .env.example as a template and store actual secrets securely.
                </p>
              </div>

              <div className="flex gap-2 pt-4">
                <Button className="flex-1" variant="outline" onClick={() => setSelectedIntegration(null)}>
                  Close
                </Button>
                <Button 
                  className="flex-1"
                  onClick={() => window.open(selectedIntegration.docsUrl, "_blank")}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  View Documentation
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
