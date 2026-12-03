import { useState } from "react";
import { Loader2, UserRound } from "lucide-react";
import { useAuth, needsDisplayName } from "@/context/AuthContext";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * Prompts signed-in users who do not yet have a real display name
 * (e.g., accounts created prior to name collection or OAuth accounts missing a name).
 */
export function CompleteNameDialog() {
  const { profile, updateMyProfile } = useAuth();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dismissedForUserId, setDismissedForUserId] = useState<string | null>(null);

  const shouldPrompt = Boolean(profile && needsDisplayName(profile) && dismissedForUserId !== profile.id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Please enter your name (at least 2 characters).");
      return;
    }
    if (trimmed.length > 100) {
      setError("Name must be 100 characters or fewer.");
      return;
    }

    setSaving(true);
    try {
      await updateMyProfile(trimmed);
      setName("");
    } catch (err) {
      setError(errorMessage(err, "Couldn't save your name. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={shouldPrompt}
      onOpenChange={(open) => {
        if (!open && profile && !saving) {
          setDismissedForUserId(profile.id);
        }
      }}
    >
      <DialogContent showCloseButton={false}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                <UserRound className="size-4" aria-hidden />
              </span>
              <div>
                <DialogTitle>What should we call you?</DialogTitle>
                <DialogDescription className="mt-1">
                  Add your name so teammates recognize you in tasks, project chats, and sign-offs.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {error && <Notice tone="error">{error}</Notice>}

          <div className="space-y-2">
            <Label htmlFor="onboarding-name">Full name</Label>
            <Input
              id="onboarding-name"
              type="text"
              autoFocus
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              maxLength={100}
              disabled={saving}
              autoComplete="name"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => profile && setDismissedForUserId(profile.id)}
            >
              Skip for now
            </Button>
            <Button type="submit" disabled={saving || name.trim().length < 2}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              {saving ? "Saving…" : "Save name"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

