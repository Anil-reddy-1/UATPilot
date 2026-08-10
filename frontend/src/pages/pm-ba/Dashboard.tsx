import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { IssuesTab } from "@/components/IssuesTab";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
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
  FileUp,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Eye,
} from "lucide-react";

interface BRD {
  id: string;
  title: string;
  originalFilename: string;
  releaseName: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  createdAt: string;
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

const statusConfig: Record<string, { label: string; variant: any; className: string }> = {
  uploaded: { label: "Uploaded", variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800" },
  processing: { label: "Processing", variant: "secondary", className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800" },
  processed: { label: "Processed", variant: "secondary", className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/30 dark:text-violet-300 dark:border-violet-800" },
  failed: { label: "Failed", variant: "destructive", className: "" },
};

export function PmBaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [brds, setBrds] = useState<BRD[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [releaseName, setReleaseName] = useState("");
  const [stats, setStats] = useState({ totalBrds: 0, readyForChecklist: 0, processed: 0, failed: 0 });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [brdsRes, statsRes] = await Promise.all([
        api.getBrds({ page: 1, limit: 50 }),
        api.getPmBaStats()
      ]);
      setBrds(brdsRes.data);
      if (statsRes.success) {
        setStats(statsRes.data);
      }
    } catch (error: any) {
      console.error("Failed to fetch dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const allowedExtensions = [".pdf", ".docx", ".txt", ".md"];
      const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
      if (!allowedExtensions.includes(ext)) {
        setUploadError(`Invalid file type. Allowed: PDF, DOCX, TXT, MD.`);
        setSelectedFile(null);
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setUploadError(`File exceeds 10 MB limit.`);
        setSelectedFile(null);
        return;
      }
      setSelectedFile(file);
      setUploadError("");
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !title.trim() || !releaseName.trim()) {
      setUploadError("Please fill in all fields and select a file");
      return;
    }
    setUploading(true);
    setUploadError("");
    setUploadSuccess("");
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("title", title.trim());
      formData.append("release_name", releaseName.trim());
      await api.uploadBrd(formData);
      setUploadSuccess("BRD uploaded successfully!");
      setSelectedFile(null);
      setTitle("");
      setReleaseName("");
      const fileInput = document.getElementById("file-input") as HTMLInputElement;
      if (fileInput) fileInput.value = "";
      fetchData();
      setTimeout(() => setUploadSuccess(""), 3000);
    } catch (error: any) {
      setUploadError(error.message || "Failed to upload BRD");
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateChecklist = async (brdId: string) => {
    setGeneratingId(brdId);
    try {
      const response = await api.generateChecklist(brdId);
      const checklistId = response.data.checklist.id;
      navigate(`/checklist/${checklistId}/review`);
    } catch (error: any) {
      alert(`Failed to generate checklist: ${error.message}`);
    } finally {
      setGeneratingId(null);
    }
  };

  const handleDeleteBrd = async (brdId: string, brdTitle: string) => {
    if (!confirm(`Are you sure you want to delete "${brdTitle}"? This action cannot be undone.`)) {
      return;
    }
    setDeletingId(brdId);
    try {
      await api.deleteBrd(brdId);
      setUploadSuccess(`BRD "${brdTitle}" deleted successfully`);
      fetchData();
      setTimeout(() => setUploadSuccess(""), 3000);
    } catch (error: any) {
      alert(`Failed to delete BRD: ${error.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        greeting={greeting()}
        title={profile?.displayName || profile?.email?.split("@")[0] || "PM / BA"}
        description="Manage BRDs, checklists, and UAT cycles"
      />

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total BRDs"
          value={stats.totalBrds}
          icon={FileText}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
        <StatCard
          label="Ready for Checklist"
          value={stats.readyForChecklist}
          icon={ClipboardList}
          iconColor="text-violet-600"
          iconBg="bg-violet-50"
        />
        <StatCard
          label="Processed"
          value={stats.processed}
          icon={CheckCircle2}
          iconColor="text-emerald-600"
          iconBg="bg-emerald-50"
        />
        <StatCard
          label="Failed"
          value={stats.failed}
          icon={AlertCircle}
          iconColor="text-rose-600"
          iconBg="bg-rose-50"
        />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="brds" className="space-y-4">
        <TabsList className="gap-4">
          <TabsTrigger value="brds" className="gap-2.5">
            <FileText className="h-3.5 w-3.5" /> BRDs & Checklists
          </TabsTrigger>
          <TabsTrigger value="issues" className="gap-2.5">
            <Bug className="h-3.5 w-3.5" /> Issues
          </TabsTrigger>
        </TabsList>

        <TabsContent value="brds" className="space-y-4">
          {/* Upload form */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Upload className="h-4 w-4 text-primary" />
                Upload Business Requirements Document
              </CardTitle>
            </CardHeader>
            <CardContent>
              {uploadSuccess && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {uploadSuccess}
                </div>
              )}
              {uploadError && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" /> {uploadError}
                </div>
              )}
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">
                      BRD Title <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="title"
                      placeholder="e.g., User Auth Module Requirements"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="release-name">
                      Release Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="release-name"
                      placeholder="e.g., Sprint 23, Release 2.5.0"
                      value={releaseName}
                      onChange={(e) => setReleaseName(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="file-input">
                    BRD File <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="file-input"
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    onChange={handleFileChange}
                    required
                    className="file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary hover:file:bg-primary/20 file:transition-colors cursor-pointer"
                  />
                  <p className="text-xs text-muted-foreground">PDF, DOCX, TXT, or MD — max 10 MB</p>
                  {selectedFile && (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <FileUp className="h-3.5 w-3.5" /> {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
                <Button type="submit" disabled={uploading || !selectedFile || !title.trim() || !releaseName.trim()}>
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Uploading…
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload BRD
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* BRD list */}
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Uploaded BRDs
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <LoadingState message="Loading BRDs…" />
              ) : brds.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No BRDs uploaded yet"
                  description="Upload your first BRD above to get started with automated checklist generation."
                />
              ) : (
                <DataTable>
                  <DataTableHeader>
                    <tr>
                      <DataTableHead>Title</DataTableHead>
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
                          <DataTableCell className="font-medium">
                            <div>
                              <div>{brd.title}</div>
                              {/* Mobile-only additional info */}
                              <div className="flex flex-col gap-1 mt-1 sm:hidden text-xs text-muted-foreground">
                                <span>{brd.releaseName}</span>
                                <span className="truncate max-w-[200px]">{brd.originalFilename}</span>
                              </div>
                            </div>
                          </DataTableCell>
                          <DataTableCell hideOnMobile>{brd.releaseName}</DataTableCell>
                          <DataTableCell className="text-muted-foreground text-xs max-w-xs truncate" hideOnMobile>
                            {brd.originalFilename}
                          </DataTableCell>
                          <DataTableCell>
                            <StatusBadge status={cfg.label} variant={cfg.variant} />
                          </DataTableCell>
                          <DataTableCell className="text-muted-foreground" hideOnMobile>
                            {formatDate(brd.createdAt)}
                          </DataTableCell>
                          <DataTableCell>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              {brd.status === "processed" ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => navigate('/dashboard/pm-ba/checklists')}
                                  className="w-full sm:w-auto"
                                >
                                  <Eye className="h-3.5 w-3.5 sm:mr-1.5" />
                                  <span className="hidden sm:inline">View Checklist</span>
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
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleDeleteBrd(brd.id, brd.title)}
                                disabled={deletingId === brd.id || generatingId === brd.id}
                              >
                                {deletingId === brd.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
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
