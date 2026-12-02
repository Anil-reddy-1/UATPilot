import { useState } from "react";
import { FileUp, Loader2, Upload } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import { ProjectLabel } from "@/components/ui/project-chip";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/project";
import { errorMessage } from "@/lib/errors";

const ALLOWED = [".pdf", ".docx", ".txt", ".md"];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Upload a BRD into a project. Pass `projectId` to lock the project
 * (project page), or `projects` to let the PM choose (dashboard).
 */
export function BrdUploadForm({
  projectId,
  projects = [],
  defaultProjectId = null,
  onUploaded,
}: {
  projectId?: string;
  projects?: ProjectSummary[];
  defaultProjectId?: string | null;
  onUploaded?: () => void;
}) {
  const [chosenProjectId, setChosenProjectId] = useState<string>(projectId ?? defaultProjectId ?? "");
  const [title, setTitle] = useState("");
  const [releaseName, setReleaseName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [inputKey, setInputKey] = useState(0);

  const targetProjectId = projectId ?? chosenProjectId;
  const ready = Boolean(file && title.trim() && releaseName.trim() && targetProjectId);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
    if (!ALLOWED.includes(ext)) {
      setMessage({ tone: "error", text: "Choose a PDF, DOCX, TXT or MD file." });
      setFile(null);
      return;
    }
    if (f.size > MAX_BYTES) {
      setMessage({ tone: "error", text: "That file is larger than 10 MB." });
      setFile(null);
      return;
    }
    setMessage(null);
    setFile(f);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || !file) return;
    setUploading(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("title", title.trim());
      form.append("release_name", releaseName.trim());
      form.append("project_id", targetProjectId);
      await api.uploadBrd(form);
      setMessage({ tone: "success", text: `"${title.trim()}" uploaded. Generate its checklist when you're ready.` });
      setTitle("");
      setReleaseName("");
      setFile(null);
      setInputKey((k) => k + 1);
      onUploaded?.();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err, "Upload failed.") });
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {message && (
        <Notice tone={message.tone} onDismiss={() => setMessage(null)}>
          {message.text}
        </Notice>
      )}

      {!projectId && (
        <div className="space-y-2">
          <Label htmlFor="brd-project">Project</Label>
          <Select value={chosenProjectId} onValueChange={setChosenProjectId}>
            <SelectTrigger id="brd-project" className="sm:w-80">
              <SelectValue placeholder={projects.length ? "Choose the client project" : "Create a project first"} />
            </SelectTrigger>
            <SelectContent>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  <ProjectLabel id={p.id} name={p.name} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="brd-title">Title</Label>
          <Input id="brd-title" placeholder="User authentication requirements" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="brd-release">Release</Label>
          <Input id="brd-release" placeholder="Release 2.5" value={releaseName} onChange={(e) => setReleaseName(e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="brd-file">Document</Label>
        <Input
          key={inputKey}
          id="brd-file"
          type="file"
          accept={ALLOWED.join(",")}
          onChange={onFile}
          className="file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1 file:text-sm file:font-medium file:text-primary hover:file:bg-accent/70 cursor-pointer"
        />
        <p className="text-xs text-muted-foreground">PDF, DOCX, TXT or MD, up to 10 MB.</p>
        {file && (
          <p className={cn("flex items-center gap-1.5 text-xs", TONE_CLASSES.success.text)}>
            <FileUp className="h-3.5 w-3.5" aria-hidden /> {file.name} (<span className="tabular">{(file.size / 1024).toFixed(1)} KB</span>)
          </p>
        )}
      </div>

      <Button type="submit" disabled={!ready || uploading}>
        {uploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Upload className="h-4 w-4 mr-2" aria-hidden />}
        {uploading ? "Uploading…" : "Upload BRD"}
      </Button>
    </form>
  );
}
