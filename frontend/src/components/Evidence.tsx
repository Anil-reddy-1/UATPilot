import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { ImageIcon, ImagePlus, Loader2, X } from "lucide-react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const MAX_SCREENSHOT_MB = 5;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Why a file can't be used as a screenshot, or null if it's fine. */
function screenshotProblem(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) return "Use a PNG, JPG, WebP or GIF image.";
  if (file.size > MAX_SCREENSHOT_MB * 1024 * 1024) return `Screenshots can be up to ${MAX_SCREENSHOT_MB} MB.`;
  return null;
}

/** Object URL for a test's stored screenshot (fetched with auth), revoked on unmount. */
function useStoredScreenshot(itemId: string | null) {
  const [state, setState] = useState<{ id: string; url: string | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!itemId) return;
    let cancelled = false;
    let created: string | null = null;
    api
      .getChecklistItemEvidence(itemId)
      .then((blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setState({ id: itemId, url: created, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ id: itemId, url: null, error: errorMessage(err, "Couldn't load the screenshot") });
      });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [itemId]);

  const current = state && state.id === itemId ? state : null;
  return { url: current?.url ?? null, error: current?.error ?? null, loading: !!itemId && !current };
}

/** Object URL preview for a locally chosen file. */
function useFilePreview(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    // Applied in a microtask so no state is set synchronously inside the effect.
    void Promise.resolve().then(() => setUrl(next));
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [file]);
  return file ? url : null;
}

/**
 * Screenshot field for the status dialog: click to choose, drag a file in, or
 * paste an image from the clipboard. Shows the screenshot already on the test
 * until a new one is picked.
 */
export function ScreenshotPicker({
  itemId,
  hasExisting,
  file,
  onChange,
}: {
  itemId: string;
  hasExisting: boolean;
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const preview = useFilePreview(file);
  const stored = useStoredScreenshot(hasExisting && !file ? itemId : null);

  const take = (candidate: File | undefined | null) => {
    if (!candidate) return;
    const issue = screenshotProblem(candidate);
    setProblem(issue);
    if (!issue) onChange(candidate);
  };

  const onPaste = (e: ClipboardEvent) => {
    const pasted = Array.from(e.clipboardData.files).find((f) => f.type.startsWith("image/"));
    if (pasted) {
      e.preventDefault();
      take(new File([pasted], pasted.name || "pasted-screenshot.png", { type: pasted.type }));
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    take(e.dataTransfer.files[0]);
  };

  const shown = preview ?? stored.url;

  return (
    <div className="min-w-0 space-y-1.5" onPaste={onPaste}>
      <label htmlFor={inputId} className="text-sm font-medium">
        Screenshot
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="sr-only"
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {shown ? (
        <div className="min-w-0 overflow-hidden rounded-lg border bg-muted/40">
          <img src={shown} alt={file ? "Screenshot you're attaching" : "Screenshot attached to this test"} className="max-h-56 w-full object-contain" />
          <div className="flex min-w-0 items-center justify-between gap-2 border-t bg-card px-3 py-2 text-xs">
            <span className="min-w-0 flex-1 truncate text-muted-foreground" title={file ? file.name : undefined}>
              {file ? `New: ${file.name} (${(file.size / 1024).toFixed(0)} KB)` : "Current screenshot"}
            </span>
            <span className="flex shrink-0 gap-1">
              <Button type="button" size="xs" variant="outline" onClick={() => inputRef.current?.click()}>
                Replace
              </Button>
              {file && (
                <Button type="button" size="icon-xs" variant="ghost" onClick={() => onChange(null)} aria-label="Remove the new screenshot">
                  <X />
                </Button>
              )}
            </span>
          </div>
        </div>
      ) : stored.loading ? (
        <div className="flex h-24 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          <span className="sr-only">Loading the current screenshot</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-6 text-center transition-colors",
            dragging ? "border-primary bg-accent" : "border-input hover:border-primary/50 hover:bg-muted/50"
          )}
        >
          <ImagePlus className="size-5 text-primary" aria-hidden />
          <span className="text-sm font-medium">Attach a screenshot</span>
          <span className="text-xs text-muted-foreground">
            Click to choose, drag it here, or paste with Ctrl+V. PNG, JPG, WebP or GIF, up to {MAX_SCREENSHOT_MB} MB.
          </span>
        </button>
      )}

      {(problem || stored.error) && (
        <p role="alert" className="text-xs text-destructive">
          {problem || stored.error}
        </p>
      )}
    </div>
  );
}

/** "Screenshot" button that opens a test's evidence in a dialog. */
export function ViewScreenshotButton({ itemId, description }: { itemId: string; description?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>
        <ImageIcon className="h-3.5 w-3.5" aria-hidden />
        Screenshot
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Test evidence</DialogTitle>
            {description && <DialogDescription className="line-clamp-2">{description}</DialogDescription>}
          </DialogHeader>
          {open && <ScreenshotFull itemId={itemId} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ScreenshotFull({ itemId }: { itemId: string }) {
  const { url, error, loading } = useStoredScreenshot(itemId);
  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden />
        <span className="sr-only">Loading screenshot</span>
      </div>
    );
  }
  if (error || !url) return <p className="text-sm text-destructive">{error ?? "Couldn't load the screenshot"}</p>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border bg-muted/40">
      <img src={url} alt="Screenshot attached as evidence for this test" className="max-h-[70vh] w-full object-contain" />
      <span className="sr-only">(opens full size in a new tab)</span>
    </a>
  );
}
