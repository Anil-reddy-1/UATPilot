import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  id:  string;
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

  return (
    <Card className="group-card hover:shadow-lg transition-all duration-200 border-l-4 border-l-indigo-500">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3 flex-1">
            <button
              onClick={() => setExpanded(!expanded)}
              className="mt-1 p-1 hover:bg-gray-100 rounded transition-colors"
            >
              {expanded ? (
                <ChevronDown className="h-5 w-5 text-gray-600" />
              ) : (
                <ChevronRight className="h-5 w-5 text-gray-600" />
              )}
            </button>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <Package className="h-5 w-5 text-indigo-600" />
                <CardTitle className="text-lg font-semibold text-gray-900">
                  {group.name}
                </CardTitle>
              </div>
              {group.description && (
                <p className="text-sm text-gray-600 mt-1 ml-7">{group.description}</p>
              )}
              <div className="flex items-center gap-3 mt-2 ml-7">
                <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 border-indigo-200">
                  {group.itemCount || 0} {group.itemCount === 1 ? "item" : "items"}
                </Badge>
                <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-200">
                  <Users className="h-3 w-3 mr-1" />
                  {group.assignedUsers?.length || 0}{" "}
                  {group.assignedUsers?.length === 1 ? "user" : "users"}
                </Badge>
              </div>
            </div>
          </div>
          {!isReadOnly && (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onEditGroup(group.id)}
                className="h-8 w-8 p-0"
              >
                <Edit2 className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDeleteGroup(group.id)}
                className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="pt-0 space-y-4">
          {/* Assigned Users */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              Assigned Users
            </h4>
            {group.assignedUsers && group.assignedUsers.length > 0 ? (
              <div className="space-y-2">
                {group.assignedUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between bg-white rounded-md px-3 py-2 border border-gray-200"
                  >
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-full bg-indigo-100 flex items-center justify-center">
                        <span className="text-sm font-medium text-indigo-700">
                          {(user.displayName || user.email).charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {user.displayName || user.email}
                        </p>
                        <p className="text-xs text-gray-500">{user.email}</p>
                      </div>
                    </div>
                    {!isReadOnly && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveUser(user.id)}
                        className="h-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500 italic">No users assigned yet</p>
            )}
          </div>

          {/* Add User */}
          {!isReadOnly && unassignedUsers.length > 0 && (
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-blue-600" />
                Add User to Group
              </h4>
              <div className="flex gap-2">
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                  className="flex-1 px-3 py-2 border border-blue-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  disabled={assigningUser}
                >
                  <option value="">Select a user...</option>
                  {unassignedUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.displayName || user.email}
                    </option>
                  ))}
                </select>
                <Button
                  onClick={handleAssignUser}
                  disabled={!selectedUserId || assigningUser}
                  size="sm"
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <UserPlus className="h-4 w-4 mr-1" />
                  {assigningUser ? "Adding..." : "Add"}
                </Button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onViewItems(group.id)}
              className="flex-1"
            >
              View {group.itemCount || 0} Items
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
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                <CheckCircle2 className="h-4 w-4 mr-1" />
                {bulkAssigning ? "Assigning..." : "Bulk Assign All Items"}
              </Button>
            )}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
