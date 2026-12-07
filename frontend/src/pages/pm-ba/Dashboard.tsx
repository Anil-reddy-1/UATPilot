import { useState, useEffect, type ComponentProps } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, displayNameOf } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { IssuesTab } from "@/components/IssuesTab";
import { BrdUploadForm } from "@/components/BrdUploadForm";
import { Notice } from "@/components/ui/notice";
import { useProjectFilter } from "@/context/ProjectFilterContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ProjectLabel } from "@/components/ui/project-chip";
import { LoadingState } from "@/components/ui/loading-state";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, DataTableHeader, DataTableBody, DataTableRow, DataTableHead, DataTableCell } from "@/components/ui/data-table";
import {
  FileText,
  Upload,
  Bug,
  ClipboardList,
  Sparkles,
  Loader2,
  CheckCircle2,
  FolderKanban,
  AlertCircle,
  Trash2,
  Eye,
} from "lucide-react";
import { errorMessage } from "@/lib/errors";
import { ROLE_THEMES } from "@/lib/roleTheme";

interface BRD {
  id: string;
  title: string;
  originalFilename: string;
  releaseName: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  createdAt: string;
  projectId: string;
  projectName?: string;
  checklistId?: string | null;
  uploader?: {
    email: string;
    displayName: string | null;
  };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

const statusConfig: Record<string, { label: string; variant: ComponentProps<typeof StatusBadge>["variant"] }> = {
  uploaded: { label: "Uploaded", variant: "info" },
  processing: { label: "Processing", variant: "info" },
  processed: { label: "Checklist ready", variant: "success" },
  failed: { label: "Failed", variant: "error" },
};

export function PmBaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [brds, setBrds] = useState<BRD[]>([]);
  const { projects, selectedProjectId, selectedProject, reloadProjects } = useProjectFilter();
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [stats, setStats] = useState({ totalBrds: 0, readyForChecklist: 0, processed: 0, failed: 0 });

  // Spinner until the data for the current project filter (or the latest
  // reload) has arrived.
  const [reloadTick, setReloadTick] = useState(0);
  const queryKey = `${selectedProjectId ?? "all"}|${reloadTick}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== queryKey;
  const fetchData = () => setReloadTick((n) => n + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.getBrds({ page: 1, limit: 50, project_id: selectedProjectId }),
      api.getPmBaStats(selectedProjectId),
    ])
      .then(([brdsRes, statsRes]) => {
        if (cancelled) return;
        setBrds(brdsRes.data);
        if (statsRes.success) setStats(statsRes.data);
      })
      .catch((err) => console.error("Failed to fetch dashboard data:", err))
      .finally(() => {
        if (!cancelled) setLoadedKey(queryKey);
      });
    return () => {
      cancelled = true;
    };
  }, [queryKey, selectedProjectId]);

  const handleGenerateChecklist = async (brdId: string) => {
    setGeneratingId(brdId);
    try {
      const response = await api.generateChecklist(brdId);
      const checklistId = response.data.checklist.id;
      navigate(`/checklist/${checklistId}/review`);
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't generate the checklist: ${errorMessage(error, "unexpected error")}` });
    } finally {
      setGeneratingId(null);
    }
  };

  const handleDeleteBrd = async (brdId: string, brdTitle: string) => {
    setDeletingId(brdId);
    try {
      await api.deleteBrd(brdId);
      setNotice({ tone: "success", text: `"${brdTitle}" deleted.` });
      fetchData();
      reloadProjects();
    } catch (error) {
      setNotice({ tone: "error", text: `Couldn't delete "${brdTitle}": ${errorMessage(error, "unexpected error")}` });
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        greeting={greeting()}
        badge={
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_THEMES.pm_ba.badgeClass}`}>
            <span className={`size-1.5 rounded-full ${ROLE_THEMES.pm_ba.dotClass}`} aria-hidden />
            PM / BA · Orchestration
          </span>
        }
        title={displayNameOf(profile, "PM / BA")}
        description={selectedProject ? `Showing ${selectedProject.name}` : "Manage BRDs, checklists, and UAT cycles across your projects"}
      />

      {notice && (
        <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total BRDs"
          value={stats.totalBrds}
          icon={FileText}
          tone="brand"
          hint="Across your projects"
        />
        <StatCard
          label="Ready for a checklist"
          value={stats.readyForChecklist}
          icon={ClipboardList}
          tone="signoff"
          hint="Not generated yet"
        />
        <StatCard
          label="Processed"
          value={stats.processed}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Failed"
          value={stats.failed}
          icon={AlertCircle}
          tone="danger"
          hint={stats.failed > 0 ? "Text extraction failed" : "Nothing failing"}
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="brds" className="space-y-4">
        <TabsList>
          <TabsTrigger value="brds" className="gap-2.5">
            <FileText className="h-3.5 w-3.5" /> BRDs and checklists
          </TabsTrigger>
          <TabsTrigger value="issues" className="gap-2.5">
            <Bug className="h-3.5 w-3.5" /> Issues
          </TabsTrigger>
        </TabsList>

        <TabsContent value="brds" className="space-y-4">
          {/* Upload form */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-primary" />
                Upload a BRD
              </CardTitle>
            </CardHeader>
            <CardContent>
              {projects.length === 0 ? (
                <EmptyState
                  icon={FolderKanban}
                  title="Create a project first"
                  description="BRDs belong to a client project. Create one, add your testers, then upload."
                  action={{ label: "Go to projects", onClick: () => navigate("/projects") }}
                />
              ) : (
                <BrdUploadForm
                  key={selectedProjectId ?? "all"}
                  projects={projects}
                  defaultProjectId={selectedProjectId}
                  onUploaded={() => { fetchData(); reloadProjects(); }}
                />
              )}
            </CardContent>
          </Card>

          {/* BRD list */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                {selectedProject ? `BRDs in ${selectedProject.name}` : "Uploaded BRDs"}
              </CardTitle>
            </CardHeader>
            <CardContent className={brds.length > 0 && !loading ? "px-0" : undefined}>
              {loading ? (
                <LoadingState message="Loading BRDs…" />
              ) : brds.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No BRDs uploaded yet"
                  description={
                    projects.length === 0
                      ? "Once you've created a project, its BRDs will be listed here."
                      : "Upload your first BRD above to get started with automated checklist generation."
                  }
                />
              ) : (
                <DataTable>
                  <DataTableHeader>
                    <tr>
                      <DataTableHead>Title</DataTableHead>
                      <DataTableHead hideOnMobile>Project</DataTableHead>
                      <DataTableHead hideOnMobile>Release</DataTableHead>
                      <DataTableHead hideOnMobile>File</DataTableHead>
                      <DataTableHead>Status</DataTableHead>
                      <DataTableHead hideOnMobile>Uploaded</DataTableHead>
                      <DataTableHead>Actions</DataTableHead>
                    </tr>
                  </DataTableHeader>
                  <DataTableBody>
                    {brds.map((brd) => {
                      const cfg = statusConfig[brd.status] || statusConfig.uploaded;
                      return (
                        <DataTableRow key={brd.id}>
                          <DataTableCell className="font-medium min-w-48">
                            <div>
                              <div>{brd.title}</div>
                              {/* Mobile-only additional info */}
                              <div className="flex flex-col gap-1 mt-1 sm:hidden text-xs text-muted-foreground">
                                <span>{brd.releaseName}</span>
                                <span className="truncate max-w-[200px]">{brd.originalFilename}</span>
                              </div>
                            </div>
                          </DataTableCell>
                          <DataTableCell hideOnMobile>
                            <button type="button" className="text-left hover:text-primary hover:underline" onClick={() => navigate(`/projects/${brd.projectId}`)}>
                              <ProjectLabel id={brd.projectId} name={brd.projectName} />
                            </button>
                          </DataTableCell>
                          <DataTableCell hideOnMobile>{brd.releaseName}</DataTableCell>
                          <DataTableCell className="text-muted-foreground text-xs max-w-xs truncate" hideOnMobile>
                            {brd.originalFilename}
                          </DataTableCell>
                          <DataTableCell>
                            <StatusBadge status={cfg.label} variant={cfg.variant} />
                          </DataTableCell>
                          <DataTableCell className="tabular whitespace-nowrap text-muted-foreground" hideOnMobile>
                            {formatDate(brd.createdAt)}
                          </DataTableCell>
                          <DataTableCell>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              {brd.checklistId ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => navigate(`/checklist/${brd.checklistId}/review`)}
                                  className="w-full sm:w-auto"
                                >
                                  <Eye className="h-3.5 w-3.5 sm:mr-1.5" />
                                  <span className="hidden sm:inline">View checklist</span>
                                  <span className="sm:hidden">View</span>
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => handleGenerateChecklist(brd.id)}
                                  disabled={brd.status !== "uploaded" || generatingId === brd.id || deletingId === brd.id}
                                  className="w-full sm:w-auto"
                                >
                                  {generatingId === brd.id ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 animate-spin sm:mr-1.5" />
                                      <span className="hidden sm:inline">Generating…</span>
                                    </>
                                  ) : (
                                    <>
                                      <Sparkles className="h-3.5 w-3.5 sm:mr-1.5" />
                                      <span className="hidden sm:inline">Generate</span>
                                      <span className="sm:hidden">Gen</span>
                                    </>
                                  )}
                                </Button>
                              )}
                              {confirmDeleteId === brd.id ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => handleDeleteBrd(brd.id, brd.title)}
                                    disabled={deletingId === brd.id}
                                  >
                                    {deletingId === brd.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Delete"}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>
                                    Keep
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setConfirmDeleteId(brd.id)}
                                  disabled={generatingId === brd.id}
                                  aria-label={`Delete ${brd.title}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </DataTableCell>
                        </DataTableRow>
                      );
                    })}
                  </DataTableBody>
                </DataTable>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="issues">
          <IssuesTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
