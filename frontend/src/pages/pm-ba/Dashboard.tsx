import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/utils/api";
import { IssuesTab } from "@/components/IssuesTab";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className: string }> = {
  uploaded:   { label: "Uploaded",   variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  processing: { label: "Processing", variant: "secondary", className: "bg-blue-50 text-blue-700 border-blue-200" },
  processed:  { label: "Processed",  variant: "secondary", className: "bg-violet-50 text-violet-700 border-violet-200" },
  failed:     { label: "Failed",     variant: "destructive", className: "" },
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
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()}</p>
        <h2 className="text-2xl font-bold mt-0.5">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage BRDs, checklists, and UAT cycles
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total BRDs",        value: stats.totalBrds,         icon: FileText,     color: "text-blue-600",   bg: "bg-blue-50" },
          { label: "Ready for Checklist",value: stats.readyForChecklist, icon: ClipboardList, color: "text-violet-600", bg: "bg-violet-50" },
          { label: "Processed",          value: stats.processed,         icon: CheckCircle2,  color: "text-emerald-600",bg: "bg-emerald-50" },
          { label: "Failed",             value: stats.failed,            icon: AlertCircle,   color: "text-rose-600",   bg: "bg-rose-50" },
        ].map((s) => (
          <Card key={s.label} className="stat-card-accent">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium">{s.label}</p>
                  <p className="text-2xl font-bold mt-1">{s.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-lg ${s.bg} flex items-center justify-center`}>
                  <s.icon className={`h-5 w-5 ${s.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="brds" className="space-y-4">
        <TabsList>
          <TabsTrigger value="brds" className="gap-1.5">
            <FileText className="h-3.5 w-3.5" /> BRDs & Checklists
          </TabsTrigger>
          <TabsTrigger value="issues" className="gap-1.5">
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
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> {uploadSuccess}
                </div>
              )}
              {uploadError && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4" /> {uploadError}
                </div>
              )}
              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="title" className="text-sm font-medium">BRD Title <span className="text-destructive">*</span></label>
                    <Input id="title" placeholder="e.g., User Auth Module Requirements" value={title} onChange={(e) => setTitle(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="release-name" className="text-sm font-medium">Release Name <span className="text-destructive">*</span></label>
                    <Input id="release-name" placeholder="e.g., Sprint 23, Release 2.5.0" value={releaseName} onChange={(e) => setReleaseName(e.target.value)} required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="file-input" className="text-sm font-medium">BRD File <span className="text-destructive">*</span></label>
                  <Input id="file-input" type="file" accept=".pdf,.docx,.txt,.md" onChange={handleFileChange} required className="file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1 file:text-sm file:font-medium file:text-primary hover:file:bg-primary/20" />
                  <p className="text-xs text-muted-foreground">PDF, DOCX, TXT, or MD — max 10 MB</p>
                  {selectedFile && (
                    <p className="text-xs text-emerald-600 flex items-center gap-1">
                      <FileUp className="h-3 w-3" /> {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
                <Button type="submit" disabled={uploading || !selectedFile || !title.trim() || !releaseName.trim()}>
                  {uploading ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Uploading…</> : <><Upload className="h-4 w-4 mr-2" /> Upload BRD</>}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* BRD list */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Uploaded BRDs</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="h-6 w-6 animate-spin mb-2" />
                  <p className="text-sm">Loading BRDs…</p>
                </div>
              ) : brds.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <FileText className="h-10 w-10 mb-3 opacity-30" />
                  <p className="text-sm">No BRDs uploaded yet. Upload your first BRD above.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left">
                        <th className="pb-3 font-medium text-muted-foreground">Title</th>
                        <th className="pb-3 font-medium text-muted-foreground">Release</th>
                        <th className="pb-3 font-medium text-muted-foreground">File</th>
                        <th className="pb-3 font-medium text-muted-foreground">Status</th>
                        <th className="pb-3 font-medium text-muted-foreground">Uploaded</th>
                        <th className="pb-3 font-medium text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {brds.map((brd) => {
                        const cfg = statusConfig[brd.status] || statusConfig.uploaded;
                        return (
                          <tr key={brd.id} className="border-b last:border-0 table-row-hover">
                            <td className="py-3 font-medium">{brd.title}</td>
                            <td className="py-3">{brd.releaseName}</td>
                            <td className="py-3 text-muted-foreground text-xs">{brd.originalFilename}</td>
                            <td className="py-3">
                              <Badge variant={cfg.variant} className={cfg.className}>{cfg.label}</Badge>
                            </td>
                            <td className="py-3 text-muted-foreground">{formatDate(brd.createdAt)}</td>
                            <td className="py-3">
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  onClick={() => handleGenerateChecklist(brd.id)}
                                  disabled={brd.status !== "uploaded" || generatingId === brd.id || deletingId === brd.id}
                                >
                                  {generatingId === brd.id ? (
                                    <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Generating…</>
                                  ) : (
                                    <><Sparkles className="h-3.5 w-3.5 mr-1.5" /> Generate Checklist</>
                                  )}
                                </Button>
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
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
