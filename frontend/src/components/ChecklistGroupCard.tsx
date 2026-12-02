import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  ChevronDown,
  ChevronRight,
  UserPlus,
  Trash2,
  Edit2,
  CheckCircle2,
  Package,
} from "lucide-react";

interface ChecklistGroup {
  id: string;
  checklistId: string;
  name: string;
  description?: string;
  itemCount?: number;
  assignedUsers?: Array<{
    id: string;
    email: string;
    displayName: string | null;
    assignedAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

interface User {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
}

interface ChecklistGroupCardProps {
  group: ChecklistGroup;
  businessUsers: User[];
  onAssignUser: (groupId: string, userId: string) => Promise<void>;
  onRemoveUser: (groupId: string, userId: string) => Promise<void>;
  onBulkAssign: (groupId: string) => Promise<void>;
  onEditGroup: (groupId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onViewItems: (groupId: string) => void;
  isReadOnly?: boolean;
}

export function ChecklistGroupCard({
  group,
  businessUsers,
  onAssignUser,
  onRemoveUser,
  onBulkAssign,
  onEditGroup,
  onDeleteGroup,
  onViewItems,
  isReadOnly = false,
}: ChecklistGroupCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [assigningUser, setAssigningUser] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [bulkAssigning, setBulkAssigning] = useState(false);

  const handleAssignUser = async () => {
    if (!selectedUserId) return;
    setAssigningUser(true);
    try {
      await onAssignUser(group.id, selectedUserId);
      setSelectedUserId("");
    } catch (error) {
      console.error("Failed to assign user:", error);
    } finally {
      setAssigningUser(false);
    }
  };

  const handleRemoveUser = async (userId: string) => {
    if (!confirm("Remove this user from the group?")) return;
    try {
      await onRemoveUser(group.id, userId);
    } catch (error) {
      console.error("Failed to remove user:", error);
    }
  };

  const handleBulkAssign = async () => {
    if (!group.assignedUsers || group.assignedUsers.length === 0) {
      alert("Please assign users to the group first before bulk assigning items.");
      return;
    }
    if (
      !confirm(
        `Bulk assign all ${group.itemCount || 0} items in this group to the assigned users?`
      )
    )
      return;

    setBulkAssigning(true);
    try {
      await onBulkAssign(group.id);
    } catch (error) {
      console.error("Failed to bulk assign:", error);
    } finally {
      setBulkAssigning(false);
    }
  };

  const unassignedUsers = businessUsers.filter(
    (u) => !group.assignedUsers?.some((au) => au.id === u.id)
  );


  const itemCount = group.itemCount || 0;
  const userCount = group.assignedUsers?.length || 0;
  const detailsId = `group-details-${group.id}`;

  return (
    <Card className="gap-0 py-0 transition-shadow duration-150 hover:shadow-sm">
      <div className="flex items-start gap-2 p-4">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={expanded ? `Collapse ${group.name}` : `Expand ${group.name}`}
          className="mt-0.5 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {expanded ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <h3 className="truncate text-sm font-semibold text-foreground">{group.name}</h3>
          </div>
          {group.description && <p className="mt-1 text-sm text-muted-foreground">{group.description}</p>}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="tabular font-medium text-foreground">{itemCount}</span> {itemCount === 1 ? "item" : "items"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3 w-3" aria-hidden />
              <span className="tabular font-medium text-foreground">{userCount}</span> {userCount === 1 ? "user" : "users"}
            </span>
          </p>
        </div>
        {!isReadOnly && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onEditGroup(group.id)}
              aria-label={`Rename ${group.name}`}
            >
              <Edit2 className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onDeleteGroup(group.id)}
              aria-label={`Delete ${group.name}`}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>

      {expanded && (
        <div id={detailsId} className="space-y-4 border-t px-4 py-4">
          {/* Assigned users */}
          <div>
            <h4 className="mb-2 text-xs font-medium text-muted-foreground">Assigned users</h4>
            {group.assignedUsers && group.assignedUsers.length > 0 ? (
              <ul className="divide-y rounded-lg border">
                {group.assignedUsers.map((user) => (
                  <li key={user.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-medium text-primary"
                        aria-hidden
                      >
                        {(user.displayName || user.email).charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{user.displayName || user.email}</p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                    {!isReadOnly && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleRemoveUser(user.id)}
                        aria-label={`Remove ${user.displayName || user.email} from the group`}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No users assigned yet</p>
            )}
          </div>

          {/* Add user */}
          {!isReadOnly && unassignedUsers.length > 0 && (
            <div>
              <label htmlFor={`group-add-user-${group.id}`} className="mb-2 block text-xs font-medium text-muted-foreground">
                Add user to group
              </label>
              <div className="flex gap-2">
                <select
                  id={`group-add-user-${group.id}`}
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30"
                  disabled={assigningUser}
                >
                  <option value="">Select a user…</option>
                  {unassignedUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.displayName || user.email}
                    </option>
                  ))}
                </select>
                <Button onClick={handleAssignUser} disabled={!selectedUserId || assigningUser} size="sm">
                  <UserPlus className="h-4 w-4 mr-1" aria-hidden />
                  {assigningUser ? "Adding…" : "Add"}
                </Button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => onViewItems(group.id)} className="flex-1">
              View <span className="tabular">{itemCount}</span> items
            </Button>
            {!isReadOnly && (
              <Button
                onClick={handleBulkAssign}
                disabled={
                  bulkAssigning ||
                  !group.assignedUsers ||
                  group.assignedUsers.length === 0 ||
                  !group.itemCount ||
                  group.itemCount === 0
                }
                size="sm"
                className="flex-1"
              >
                <CheckCircle2 className="h-4 w-4 mr-1" aria-hidden />
                {bulkAssigning ? "Assigning…" : "Bulk assign all items"}
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
