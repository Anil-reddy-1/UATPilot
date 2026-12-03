import { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { Check, KeyRound, Loader2, Mail, Shield, Calendar } from "lucide-react";
import { auth } from "@/firebase";
import { useAuth, displayNameOf, isPlaceholderName } from "@/context/AuthContext";
import { errorMessage } from "@/lib/errors";
import { cn, initialsOf } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";

const ROLE_CONFIG: Record<string, { label: string; pill: string; avatar: string }> = {
  business_user: {
    label: "Business user",
    pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    avatar: "bg-emerald-600 text-white",
  },
  pm_ba: {
    label: "PM / BA",
    pill: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    avatar: "bg-blue-600 text-white",
  },
  business_owner: {
    label: "Business owner",
    pill: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    avatar: "bg-violet-600 text-white",
  },
  admin: {
    label: "Admin",
    pill: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
    avatar: "bg-slate-700 text-white",
  },
};

export function Profile() {
  const { profile, firebaseUser, updateMyProfile } = useAuth();
  const [editedName, setEditedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const [sendingReset, setSendingReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  if (!profile) return null;

  const savedName = !isPlaceholderName(profile.displayName) ? (profile.displayName?.trim() ?? "") : "";
  const nameValue = editedName ?? savedName;
  const trimmedName = nameValue.trim();
  const hasChanged = trimmedName !== savedName;

  const roleInfo = ROLE_CONFIG[profile.role] ?? {
    label: profile.role,
    pill: "bg-muted text-muted-foreground",
    avatar: "bg-primary text-primary-foreground",
  };

  const previewLabel = trimmedName || displayNameOf(profile, profile.email);
  const previewInitials = initialsOf(trimmedName || (!isPlaceholderName(profile.displayName) ? profile.displayName : null), profile.email.split("@")[0]);

  const providers = firebaseUser?.providerData?.map((p) => p.providerId) ?? [];
  const hasPasswordProvider = providers.length === 0 || providers.includes("password");
  const hasGoogleProvider = providers.includes("google.com");

  const memberSince = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "—";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (trimmedName.length < 2) {
      setNotice({ tone: "error", text: "Name must be at least 2 characters." });
      return;
    }
    if (trimmedName.length > 100) {
      setNotice({ tone: "error", text: "Name must be 100 characters or fewer." });
      return;
    }

    setSaving(true);
    try {
      await updateMyProfile(trimmedName);
      setEditedName(null);
      setNotice({ tone: "success", text: "Your profile has been updated." });
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, "Couldn't update your profile. Please try again.") });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordReset = async () => {
    setResetNotice(null);
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, profile.email);
      setResetNotice({ tone: "success", text: `Password reset email sent to ${profile.email}.` });
    } catch (err) {
      setResetNotice({ tone: "error", text: errorMessage(err, "Couldn't send password reset email.") });
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-3xl mx-auto">
      <PageHeader
        title="Profile"
        description="Manage your display name and review your account details"
      />

      <Card>
        <form onSubmit={handleSave}>
          <CardHeader className="border-b pb-5">
            <div className="flex items-center gap-4">
              <Avatar size="lg" className="size-12">
                <AvatarFallback className={cn(roleInfo.avatar, "text-base font-semibold")}>
                  {previewInitials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="truncate text-lg">{previewLabel}</CardTitle>
                  <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", roleInfo.pill)}>
                    {roleInfo.label}
                  </span>
                </div>
                <CardDescription className="truncate mt-0.5">{profile.email}</CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            {notice && (
              <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
                {notice.text}
              </Notice>
            )}

            <div className="space-y-2">
              <Label htmlFor="profile-name">Full name</Label>
              <Input
                id="profile-name"
                type="text"
                placeholder="Enter your full name"
                value={nameValue}
                onChange={(e) => {
                  setEditedName(e.target.value);
                  if (notice) setNotice(null);
                }}
                required
                minLength={2}
                maxLength={100}
                disabled={saving}
                autoComplete="name"
              />
              <p className="text-xs text-muted-foreground">
                This name is shown to teammates in tasks, project chats, emails, and sign-off reports.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="profile-email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    id="profile-email"
                    type="email"
                    value={profile.email}
                    disabled
                    className="pl-9"
                  />
                </div>
                <p className="text-xs text-muted-foreground">Sign-in email cannot be changed here.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-role">Role</Label>
                <div className="relative">
                  <Shield className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    id="profile-role"
                    type="text"
                    value={roleInfo.label}
                    disabled
                    className="pl-9"
                  />
                </div>
                <p className="text-xs text-muted-foreground">Roles are managed by an administrator.</p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
              <Calendar className="h-3.5 w-3.5" aria-hidden />
              <span>Member since {memberSince}</span>
            </div>
          </CardContent>

          <CardFooter className="mt-5 justify-end gap-2">
            {editedName !== null && hasChanged && (
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => {
                  setEditedName(null);
                  setNotice(null);
                }}
              >
                Cancel
              </Button>
            )}
            <Button type="submit" disabled={saving || !hasChanged || trimmedName.length < 2}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  Saving…
                </>
              ) : (
                <>
                  <Check className="mr-2 h-4 w-4" aria-hidden />
                  Save changes
                </>
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden />
            Account security
          </CardTitle>
          <CardDescription>
            {hasGoogleProvider && !hasPasswordProvider
              ? "You sign in with Google. Password management is handled through your Google account."
              : "Request a password reset link if you'd like to change your password."}
          </CardDescription>
        </CardHeader>
        {hasPasswordProvider && (
          <CardContent className="space-y-3">
            {resetNotice && (
              <Notice tone={resetNotice.tone} onDismiss={() => setResetNotice(null)}>
                {resetNotice.text}
              </Notice>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={handlePasswordReset}
              disabled={sendingReset}
            >
              {sendingReset && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              {sendingReset ? "Sending reset email…" : "Send password reset email"}
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}

