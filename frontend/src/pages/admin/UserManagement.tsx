import { useState, useEffect, useCallback } from "react";
import { api } from "@/utils/api";
import { isPlaceholderName } from "@/context/AuthContext";
import { errorMessage } from "@/lib/errors";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { cn, initialsOf } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Search, Loader2, UserPlus, Filter, X } from "lucide-react";

interface User {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin";
  createdAt: string;
  updatedAt: string;
}

// Same role colours as the sidebar avatars.
const roleConfig: Record<string, { label: string; pill: string; avatar: string; dot: string }> = {
  business_user: {
    label: "Business user",
    pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    avatar: "bg-emerald-600 text-white",
    dot: "bg-emerald-600",
  },
  pm_ba: {
    label: "PM / BA",
    pill: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    avatar: "bg-blue-600 text-white",
    dot: "bg-blue-600",
  },
  business_owner: {
    label: "Business owner",
    pill: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    avatar: "bg-violet-600 text-white",
    dot: "bg-violet-600",
  },
  admin: {
    label: "Admin",
    pill: "bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-300",
    avatar: "bg-slate-700 text-white",
    dot: "bg-slate-700",
  },
};

export function UserManagement() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [newRole, setNewRole] = useState<string>("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const limit = 20;

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params: { page: number; limit: number; role?: string } = {
        page: currentPage,
        limit,
      };
      if (roleFilter !== "all") {
        params.role = roleFilter;
      }
      const response = await api.getUsers(params);
      setUsers(response.data || []);
      if (response.meta?.pagination) {
        setTotalPages(response.meta.pagination.totalPages);
        setTotalCount(response.meta.pagination.total);
      }
    } catch (error) {
      setError(errorMessage(error, "Failed to fetch users"));
    } finally {
      setLoading(false);
    }
  }, [currentPage, roleFilter]);

  // Loads start a microtask after the effect, so no state is set synchronously inside it.
  useEffect(() => {
    void Promise.resolve().then(fetchUsers);
  }, [fetchUsers]);

  const handleEditRole = (user: User) => {
    setEditingUserId(user.id);
    setNewRole(user.role);
  };

  const handleSaveRole = async (userId: string) => {
    if (!newRole) return;
    setUpdatingId(userId);
    try {
      await api.updateUserRole(userId, newRole);
      setEditingUserId(null);
      fetchUsers();
    } catch (err) {
      alert(`Failed to update role: ${errorMessage(err, "unknown error")}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value);
    setCurrentPage(1); // Reset to first page when filter changes
  };

  const clearFilters = () => {
    setRoleFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  // Client-side search filter (could be moved to backend for better performance)
  const filteredUsers = users.filter((user) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      user.email.toLowerCase().includes(query) ||
      user.displayName?.toLowerCase().includes(query) ||
      user.id.toLowerCase().includes(query)
    );
  });

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="User management"
        description="Manage user accounts and role assignments"
        action={
          <Button disabled>
            <UserPlus className="h-4 w-4 mr-2" aria-hidden />
            Add user
          </Button>
        }
      />

      {/* Role counts double as filters */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: "Total users", value: totalCount, role: "all" },
          { label: "Business users", value: users.filter((u) => u.role === "business_user").length, role: "business_user" },
          { label: "PM / BA", value: users.filter((u) => u.role === "pm_ba").length, role: "pm_ba" },
          { label: "Business owners", value: users.filter((u) => u.role === "business_owner").length, role: "business_owner" },
          { label: "Admins", value: users.filter((u) => u.role === "admin").length, role: "admin" },
        ].map((stat) => {
          const selected = roleFilter === stat.role;
          return (
            <button
              key={stat.role}
              type="button"
              aria-pressed={selected}
              onClick={() => handleRoleFilterChange(stat.role)}
              className={cn(
                "rounded-xl border bg-card p-4 text-left shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected && "border-primary ring-1 ring-primary hover:border-primary"
              )}
            >
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                {roleConfig[stat.role] && <span aria-hidden className={cn("size-2 rounded-full", roleConfig[stat.role].dot)} />}
                {stat.label}
              </span>
              <span className="tabular mt-1.5 block text-2xl font-semibold leading-none tracking-tight text-foreground">
                {stat.value}
              </span>
            </button>
          );
        })}
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <CardHeader className="gap-4 pb-3">
          <CardTitle className="flex items-center gap-2 text-[15px] font-semibold">
            Users <span className="tabular text-sm font-normal text-muted-foreground">{filteredUsers.length}</span>
          </CardTitle>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                aria-label="Search users"
                placeholder="Search by email, name, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="w-full sm:w-48">
              <Select value={roleFilter} onValueChange={handleRoleFilterChange}>
                <SelectTrigger aria-label="Filter by role">
                  <Filter className="h-4 w-4 mr-2" aria-hidden />
                  <SelectValue placeholder="Filter by role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="business_user">Business user</SelectItem>
                  <SelectItem value="pm_ba">PM / BA</SelectItem>
                  <SelectItem value="business_owner">Business owner</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {(roleFilter !== "all" || searchQuery) && (
              <Button variant="ghost" onClick={clearFilters}>
                <X className="h-4 w-4 mr-2" aria-hidden />
                Clear
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" aria-hidden />
              <p className="text-sm">Loading users…</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No users found"
              description={searchQuery || roleFilter !== "all" ? "Try adjusting your filters" : "No users have been created yet"}
            />
          ) : (
            <>
              <div className="-mx-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th scope="col" className="px-4 pb-2.5 font-medium">User</th>
                      <th scope="col" className="px-3 pb-2.5 font-medium">Email</th>
                      <th scope="col" className="px-3 pb-2.5 font-medium">Role</th>
                      <th scope="col" className="px-3 pb-2.5 font-medium">Created</th>
                      <th scope="col" className="px-4 pb-2.5 font-medium"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => {
                      const roleInfo = roleConfig[user.role];
                      return (
                        <tr key={user.id} className="border-b transition-colors duration-150 last:border-0 hover:bg-muted/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span
                                aria-hidden
                                className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium", roleInfo.avatar)}
                              >
                                {initialsOf(isPlaceholderName(user.displayName) ? null : user.displayName, user.email.split("@")[0])}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-medium text-foreground">
                                  {!isPlaceholderName(user.displayName) ? user.displayName : "No name"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  ID: {user.id.slice(0, 8)}...
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-foreground">{user.email}</td>
                          <td className="px-3 py-3">
                            {editingUserId === user.id ? (
                              <Select value={newRole} onValueChange={setNewRole}>
                                <SelectTrigger className="w-[160px] h-8" aria-label={`Role for ${user.displayName || user.email}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="business_user">Business user</SelectItem>
                                  <SelectItem value="pm_ba">PM / BA</SelectItem>
                                  <SelectItem value="business_owner">Business owner</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", roleInfo.pill)}>
                                {roleInfo.label}
                              </span>
                            )}
                          </td>
                          <td className="tabular whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">
                            {formatDate(user.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {editingUserId === user.id ? (
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  onClick={() => handleSaveRole(user.id)}
                                  disabled={updatingId === user.id}
                                >
                                  {updatingId === user.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setEditingUserId(null)}
                                  disabled={updatingId === user.id}
                                >
                                  Cancel
                                </Button>
                              </div>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleEditRole(user)}
                              >
                                Edit role
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t pt-4">
                  <p className="tabular text-sm text-muted-foreground">
                    Page {currentPage} of {totalPages} ({totalCount} total users)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Notice tone="info">
        Users are authenticated via Firebase. New users are automatically synced to the
        database on first login. Role assignment functionality is planned for a future
        release.
      </Notice>
    </div>
  );
}
