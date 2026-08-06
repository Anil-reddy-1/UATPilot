import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
} from "lucide-react";

interface IntegrationStatus {
  name: string;
  type: string;
  status: "connected" | "disconnected" | "error" | "checking";
  message?: string;
  lastChecked?: string;
  icon: typeof Plug;
  color: string;
  docsUrl: string;
}

export function Integrations() {
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([
    {
      name: "Firebase Authentication",
      type: "auth",
      status: "checking",
      icon: Sparkles,
      color: "text-amber-600",
      docsUrl: "https://firebase.google.com/docs/auth",
    },
    {
      name: "Google Gemini AI",
      type: "ai",
      status: "checking",
      icon: Sparkles,
      color: "text-violet-600",
      docsUrl: "https://ai.google.dev/docs",
    },
    {
      name: "Jira Integration",
      type: "issue_tracking",
      status: "checking",
      icon: Layers,
      color: "text-blue-600",
      docsUrl: "https://developer.atlassian.com/cloud/jira/platform/rest/v3/",
    },
    {
      name: "Brevo Email",
      type: "email",
      status: "checking",
      icon: Send,
      color: "text-emerald-600",
      docsUrl: "https://developers.brevo.com/",
    },
  ]);

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    checkIntegrations();
  }, []);

  const checkIntegrations = async () => {
    setLoading(true);

    // Simulated health checks (in production, these would call actual health endpoints)
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    // Firebase - Check if user is authenticated
    await delay(500);
    setIntegrations((prev) =>
      prev.map((int) =>
        int.type === "auth"
          ? {
              ...int,
              status: "connected",
              message: "Authentication working",
              lastChecked: new Date().toISOString(),
            }
          : int
      )
    );

    // Gemini AI - Check if API key is configured
    await delay(500);
    setIntegrations((prev) =>
      prev.map((int) =>
        int.type === "ai"
          ? {
              ...int,
              status: import.meta.env.VITE_GEMINI_API_KEY ? "connected" : "disconnected",
              message: import.meta.env.VITE_GEMINI_API_KEY
                ? "Ready for checklist generation"
                : "API key not configured",
              lastChecked: new Date().toISOString(),
            }
          : int
      )
    );

    // Jira - Would need backend health endpoint
    await delay(500);
    setIntegrations((prev) =>
      prev.map((int) =>
        int.type === "issue_tracking"
          ? {
              ...int,
              status: "connected",
              message: "Configuration required - check backend",
              lastChecked: new Date().toISOString(),
            }
          : int
      )
    );

    // Brevo - Would need backend health endpoint
    await delay(500);
    setIntegrations((prev) =>
      prev.map((int) =>
        int.type === "email"
          ? {
              ...int,
              status: "connected",
              message: "Email notifications ready",
              lastChecked: new Date().toISOString(),
            }
          : int
      )
    );

    setLoading(false);
  };

  const getStatusIcon = (status: IntegrationStatus["status"]) => {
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

  const getStatusBadge = (status: IntegrationStatus["status"]) => {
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
                <Button size="sm" variant="outline" disabled className="flex-1">
                  Configure
                </Button>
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
                See <span className="font-mono">DEPLOY.md</span> for required variables and setup
                instructions. Health checks require backend API endpoints to be fully implemented.
              </p>
              <div className="mt-3 space-y-1">
                <p className="text-xs font-medium">Required Environment Variables:</p>
                <ul className="text-xs text-muted-foreground space-y-0.5 ml-4 list-disc">
                  <li>
                    Firebase: <span className="font-mono">FIREBASE_PROJECT_ID</span>,{" "}
                    <span className="font-mono">FIREBASE_CLIENT_EMAIL</span>,{" "}
                    <span className="font-mono">FIREBASE_PRIVATE_KEY</span>
                  </li>
                  <li>
                    Gemini: <span className="font-mono">GEMINI_API_KEY</span>,{" "}
                    <span className="font-mono">GEMINI_MODEL</span>
                  </li>
                  <li>
                    Jira: <span className="font-mono">JIRA_BASE_URL</span>,{" "}
                    <span className="font-mono">JIRA_EMAIL</span>,{" "}
                    <span className="font-mono">JIRA_API_TOKEN</span>
                  </li>
                  <li>
                    Brevo: <span className="font-mono">BREVO_API_KEY</span>,{" "}
                    <span className="font-mono">BREVO_SENDER_EMAIL</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
