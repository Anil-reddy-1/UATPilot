import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { api } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Notice } from "@/components/ui/notice";
import type { ProjectMember } from "@/types/project";
import { errorMessage } from "@/lib/errors";

const NONE = "__none__";

/**
 * Add a checklist item the AI missed. Assigning is only offered once the
 * checklist is active, and only to members of this project.
 */
export function AddChecklistItemForm({
  checklistId,
  members,
  groups,
  canAssign,
  onAdded,
  onCancel,
}: {
  checklistId: string;
  members: ProjectMember[];
  groups: { id: string; name: string }[];
  canAssign: boolean;
  onAdded: () => void;
  onCancel: () => void;
}) {
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [groupId, setGroupId] = useState(NONE);
  const [assignee, setAssignee] = useState(NONE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const testers = members.filter((m) => m.role === "business_user");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.addChecklistItem(checklistId, {
        description: description.trim(),
        ...(reference.trim() ? { sourceAcReference: reference.trim() } : {}),
        ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
        ...(groupId !== NONE ? { groupId } : {}),
        ...(canAssign && assignee !== NONE ? { assignedTo: assignee } : {}),
      });
      setDescription("");
      setReference("");
      setDueAt("");
      setGroupId(NONE);
      setAssignee(NONE);
      onAdded();
    } catch (err) {
      setError(errorMessage(err, "Couldn't add the item."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-primary/30 bg-card p-5 shadow-xs">
      {error && <Notice tone="error">{error}</Notice>}
      <div className="space-y-2">
        <Label htmlFor="new-item-description">What should the tester check?</Label>
        <Textarea
          id="new-item-description"
          rows={3}
          autoFocus
          placeholder="Sign out from the profile menu and confirm you land on the login page."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="new-item-reference">BRD reference</Label>
          <Input id="new-item-reference" placeholder="AC-12" value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-item-due">Due (optional)</Label>
          <Input id="new-item-due" type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
        </div>
        {groups.length > 0 && (
          <div className="space-y-2">
            <Label htmlFor="new-item-group">Group (optional)</Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger id="new-item-group">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>No group</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {canAssign && (
          <div className="space-y-2">
            <Label htmlFor="new-item-assignee">Assign to (optional)</Label>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger id="new-item-assignee">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Not assigned</SelectItem>
                {testers.map((m) => (
                  <SelectItem key={m.id} value={m.id}>{m.displayName || m.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={!description.trim() || saving}>
          {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Plus className="h-4 w-4 mr-2" aria-hidden />}
          Add item
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
