import { useState, useEffect, useRef } from "react";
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
  CloudUpload,
} from "lucide-react";

interface BRD {
  id: string;
  title: string;
  originalFilename: string;
  releaseName: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  createdAt: string;
  uploader?: { email: string; displayName: string | null };
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

const statusConfig: Record<
  string,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className: string }
> = {
  uploaded:   { label: "Uploaded",   variant: "secondary", className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400" },
  processing: { label: "Processing", variant: "secondary", className: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400" },
  processed:  { label: "Processed",  variant: "secondary", className: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/20 dark:text-violet-400" },
  failed:     { label: "Failed",     variant: "destructive", className: "" },
};

export function PmBaDashboard() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const [brds, setBrds] = useState<BRD[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [releaseName, setReleaseName] = useState("");
  const [stats, setStats] = useState({ totalBrds: 0, readyForChecklist: 0, processed: 0, failed: 0 });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [brdsRes, statsRes] = await Promise.all([
        api.getBrds({ page: 1, limit: 50 }),
        api.getPmBaStats(),
      ]);
      setBrds(brdsRes.data);
      if (statsRes.success) setStats(statsRes.data);
    } catch (error: any) {
      console.error("Failed to fetch dashboard data:", error);
    } finally {
      setLoading(false);
    }
  };

  const validateFile = (file: File): string | null => {
    const allowedExtensions = [".pdf", ".docx", ".txt", ".md"];
    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (!allowedExtensions.includes(ext))
      return "Invalid file type. Allowed: PDF, DOCX, TXT, MD.";
    if (file.size > 10 * 1024 * 1024)
      return "File exceeds 10 MB limit.";
    return null;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const err = validateFile(file);
    if (err) { setUploadError(err); setSelectedFile(null); return; }
    setSelectedFile(file);
    setUploadError("");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const err = validateFile(file);
    if (err) { setUploadError(err); setSelectedFile(null); return; }
    setSelectedFile(file);
    setUploadError("");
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
      if (fileInputRef.current) fileInputRef.current.value = "";
      fetchData();
      setTimeout(() => setUploadSuccess(""), 4000);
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

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  return (
    <div className="p-5 sm:p-6 space-y-6 max-w-6xl mx-auto">
      {/* ── Page header ── */}
      <div>
        <p className="text-sm text-muted-foreground">{greeting()},</p>
        <h2 className="text-xl sm:text-2xl font-bold mt-0.5 tracking-tight">
          {profile?.displayName || profile?.email?.split("@")[0]}
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Manage BRDs, checklists, and UAT cycles
        </p>
      </div>

      {/* ── Stat cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: "Total BRDs",         value: stats.totalBrds,         icon: FileText,     iconColor: "text-blue-600 dark:text-blue-400",    iconBg: "bg-blue-50 dark:bg-blue-900/30" },
          { label: "Ready for Checklist", value: stats.readyForChecklist, icon: ClipboardList, iconColor: "text-violet-600 dark:text-violet-400", iconBg: "bg-violet-50 dark:bg-violet-900/30" },
          { label: "Processed",           value: stats.processed,         icon: CheckCircle2, iconColor: "text-emerald-600 dark:text-emerald-400",iconBg: "bg-emerald-50 dark:bg-emerald-900/30" },
          { label: "Failed",              value: stats.failed,            icon: AlertCircle,  iconColor: "text-rose-600 dark:text-rose-400",    iconBg: "bg-rose-50 dark:bg-rose-900/30" },
        ].map((s) => (
          <Card key={s.label} className="stat-card-accent border-border/60">
            <CardContent className="pt-5 pb-5 px-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-medium leading-none">{s.label}</p>
                  <p className="text-2xl font-bold mt-2 tracking-tight">{s.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-xl ${s.iconBg} flex items-center justify-center shrink-0`}>
                  <s.icon className={`h-5 w-5 ${s.iconColor}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ── Tabs ── */}
      <Tabs defaultValue="brds" className="space-y-5">
        <TabsList className="h-10">
          <TabsTrigger value="brds" className="gap-1.5 text-sm">
            <FileText className="h-3.5 w-3.5" /> BRDs & Checklists
          </TabsTrigger>
          <TabsTrigger value="issues" className="gap-1.5 text-sm">
            <Bug className="h-3.5 w-3.5" /> Issues
          </TabsTrigger>
        </TabsList>

        <TabsContent value="brds" className="space-y-5">
          {/* ── Upload form ── */}
          <Card className="border-border/60">
            <CardHeader className="pb-4 pt-5 px-5">
              <CardTitle className="text-base flex items-center gap-2">
                <Upload className="h-4.5 w-4.5 text-primary" />
                Upload Business Requirements Document
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {uploadSuccess && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4 shrink-0" /> {uploadSuccess}
                </div>
              )}
              {uploadError && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" /> {uploadError}
                </div>
              )}

              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="title" className="text-sm font-medium">
                      BRD Title <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="title"
                      placeholder="e.g., User Auth Module Requirements"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="release-name" className="text-sm font-medium">
                      Release Name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="release-name"
                      placeholder="e.g., Sprint 23, Release 2.5.0"
                      value={releaseName}
                      onChange={(e) => setReleaseName(e.target.value)}
                      required
                      className="h-10"
                    />
                  </div>
                </div>

                {/* Drag-and-drop zone */}
                <div
                  className={`upload-zone${dragOver ? " drag-over" : ""}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input
                    ref={fileInputRef}
                    id="file-input"
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <CloudUpload className={`h-8 w-8 mx-auto mb-3 transition-colors ${dragOver ? "text-primary" : "text-muted-foreground/40"}`} />
                  {selectedFile ? (
                    <div>
                      <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5">
                        <FileUp className="h-4 w-4" /> {selectedFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {(selectedFile.size / 1024).toFixed(1)} KB — click to change
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Drag & drop your BRD here, or <span className="text-primary underline underline-offset-2">browse</span>
                      </p>
                      <p className="text-xs text-muted-foreground mt-1.5">
                        PDF, DOCX, TXT, or MD — max 10 MB
                      </p>
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={uploading || !selectedFile || !title.trim() || !releaseName.trim()}
                  className="h-10 font-semibold active:scale-[0.98] transition-all"
                >
                  {uploading ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Uploading…</>
                  ) : (
                    <><Upload className="h-4 w-4" /> Upload BRD</>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* ── BRD list ── */}
          <Card className="border-border/60">
            <CardHeader className="pb-3 pt-5 px-5">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Uploaded BRDs
                <Badge variant="secondary" className="ml-auto text-xs">
                  {brds.length} total
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5 pb-5">
              {loading ? (
                <div className="space-y-3 py-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-4">
                      <div className="skeleton h-4 flex-1" />
                      <div className="skeleton h-4 w-24" />
                      <div className="skeleton h-6 w-20 rounded-full" />
                    </div>
                  ))}
                </div>
              ) : brds.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
                  <div className="h-16 w-16 rounded-2xl bg-muted flex items-center justify-center mb-4">
                    <FileText className="h-8 w-8 opacity-30" />
                  </div>
                  <p className="font-semibold text-sm">No BRDs uploaded yet</p>
                  <p className="text-xs mt-1.5 text-center max-w-xs">
                    Upload your first Business Requirements Document using the form above.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-5 px-5">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border/60">
                        {["Title", "Release", "File", "Status", "Uploaded", "Actions"].map((h) => (
                          <th key={h} className="pb-3 pt-1 font-medium text-muted-foreground text-left text-xs whitespace-nowrap pr-4">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {brds.map((brd) => {
                        const cfg = statusConfig[brd.status] || statusConfig.uploaded;
                        return (
                          <tr key={brd.id} className="table-row-hover">
                            <td className="py-3 font-semibold pr-4 max-w-[200px]">
                              <span className="truncate block">{brd.title}</span>
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground text-xs font-medium">
                              {brd.releaseName}
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground text-xs max-w-[150px]">
                              <span className="truncate block">{brd.originalFilename}</span>
                            </td>
                            <td className="py-3 pr-4">
                              <Badge variant={cfg.variant} className={`${cfg.className} text-[11px]`}>
                                {cfg.label}
                              </Badge>
                            </td>
                            <td className="py-3 pr-4 text-muted-foreground text-xs whitespace-nowrap">
                              {formatDate(brd.createdAt)}
                            </td>
                            <td className="py-3">
                              <Button
                                size="sm"
                                className="h-8 text-xs font-semibold active:scale-[0.97] transition-all"
                                onClick={() => handleGenerateChecklist(brd.id)}
                                disabled={brd.status !== "uploaded" || generatingId === brd.id}
                              >
                                {generatingId === brd.id ? (
                                  <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Generating…</>
                                ) : (
                                  <><Sparkles className="h-3.5 w-3.5" /> Generate Checklist</>
                                )}
                              </Button>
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
