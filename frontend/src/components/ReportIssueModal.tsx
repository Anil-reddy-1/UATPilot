/**
 * Report Issue Modal Component
 * Part of FR-006: Issue Reporting
 * Allows business users to report issues for checklist items
 */

import { useState } from "react";
import { api } from "../utils/api";
import { Sparkles, Loader2 } from "lucide-react";
import { errorMessage } from "@/lib/errors";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { TONE_CLASSES } from "@/lib/status";
import { cn } from "@/lib/utils";

// Must match reportIssueSchema in backend/src/middleware/issueValidation.js
export const MIN_DESCRIPTION_LENGTH = 10;

interface ReportIssueModalProps {
  checklistItemId: string;
  checklistItemDescription: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ReportIssueModal({
  checklistItemId,
  checklistItemDescription,
  onClose,
  onSuccess,
}: ReportIssueModalProps) {
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<"low" | "medium" | "high" | "critical">("medium");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [error, setError] = useState("");
  const trimmedLength = description.trim().length;
  const isLongEnough = trimmedLength >= MIN_DESCRIPTION_LENGTH;

  const handleEnhance = async () => {
    if (!description.trim()) {
      setError("Please write some text to enhance.");
      return;
    }
    
    try {
      setIsEnhancing(true);
      setError("");
      const response = await api.enhanceIssue(description);
      if (response.success && response.data?.enhancedText) {
        setDescription(response.data.enhancedText);
      }
    } catch (err) {
      setError(errorMessage(err, "Failed to enhance description"));
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!description.trim()) {
      setError("Issue description is required");
      return;
    }
    if (!isLongEnough) {
      setError(`Please describe the issue in at least ${MIN_DESCRIPTION_LENGTH} characters.`);
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await api.reportIssue(checklistItemId, {
        description: description.trim(),
        severity,
      });

      // Show success message if Jira sync failed
      if (response.warning) {
        alert(response.warning);
      }

      onSuccess();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Failed to report issue"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>Report issue</DialogTitle>
          <DialogDescription>Tell the team what went wrong while testing this item.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {error && <Notice tone="error">{error}</Notice>}

            <div className="rounded-lg bg-muted/60 px-3 py-2.5">
              <p className="text-xs text-muted-foreground">Checklist item</p>
              <p className="mt-0.5 text-sm text-foreground">{checklistItemDescription}</p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="issue-description">Issue description</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleEnhance}
                  disabled={isEnhancing || !description.trim() || isSubmitting}
                  className="text-primary"
                >
                  {isEnhancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Sparkles className="h-3.5 w-3.5" aria-hidden />}
                  {isEnhancing ? "Enhancing…" : "Enhance with AI"}
                </Button>
              </div>
              <Textarea
                id="issue-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="Describe the issue you encountered during testing…"
                required
                aria-required="true"
                aria-label="Issue description"
                aria-describedby="issue-description-hint"
                disabled={isSubmitting}
              />
              <p id="issue-description-hint" className="flex justify-between gap-3 text-xs text-muted-foreground">
                <span>
                  Provide clear details about what went wrong and how to reproduce it (at least{" "}
                  {MIN_DESCRIPTION_LENGTH} characters).
                </span>
                <span
                  aria-live="polite"
                  className={cn("tabular whitespace-nowrap", trimmedLength > 0 && !isLongEnough && TONE_CLASSES.danger.text)}
                >
                  {isLongEnough
                    ? `${trimmedLength} characters`
                    : `${MIN_DESCRIPTION_LENGTH - trimmedLength} more needed`}
                </span>
              </p>
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Severity</legend>
              <div className="flex flex-wrap gap-2">
                {(["low", "medium", "high", "critical"] as const).map((sev) => (
                  <label
                    key={sev}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition-colors duration-150 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                      severity === sev ? "border-primary bg-accent" : "hover:bg-muted/50"
                    )}
                  >
                    <input
                      type="radio"
                      name="severity"
                      value={sev}
                      checked={severity === sev}
                      onChange={(e) => setSeverity(e.target.value as "low" | "medium" | "high" | "critical")}
                      disabled={isSubmitting}
                      className="accent-primary"
                    />
                    <StatusBadge status={sev} />
                  </label>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">Low:</span> Minor cosmetic issue •{" "}
                <span className="font-medium text-foreground">Medium:</span> Affects functionality but has workaround •{" "}
                <span className="font-medium text-foreground">High:</span> Major feature broken •{" "}
                <span className="font-medium text-foreground">Critical:</span> Blocking issue, cannot proceed
              </p>
            </fieldset>

            <Notice tone="info">
              This issue will be automatically created in Jira and tracked for resolution. The checklist item status
              will be set to “Issue raised” until all issues are resolved.
            </Notice>
          </div>

          <DialogFooter className="mx-0 mb-0 px-5 py-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || !isLongEnough}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {isSubmitting ? "Reporting…" : "Report issue"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
