import { useState, useEffect, useCallback } from "react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Users,
  Search,
  Loader2,
  UserPlus,
  Shield,
  Mail,
  Calendar,
  Filter,
  X,
} from "lucide-react";

interface User {
  id: string;
  firebaseUid: string;
  email: string;
  displayName: string | null;
  role: "business_user" | "pm_ba" | "business_owner" | "admin";
  createdAt: string;
  updatedAt: string;
}

const roleConfig: Record<string, { label: string; color: string; icon: typeof Shield }> = {
  business_user: { label: "Business User", color: "bg-emerald-100 text-emerald-700 border-emerald-200", icon: Users },
  pm_ba: { label: "PM / BA", color: "bg-blue-100 text-blue-700 border-blue-200", icon: Shield },
  business_owner: { label: "Business Owner", color: "bg-amber-100 text-amber-700 border-amber-200", icon: Shield },
  admin: { label: "Admin", color: "bg-rose-100 text-rose-700 border-rose-200", icon: Shield },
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
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">User Management</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage user accounts and role assignments
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Users", value: totalCount, role: "all" },
          { label: "Business Users", value: users.filter((u) => u.role === "business_user").length, role: "business_user" },
          { label: "PM / BA", value: users.filter((u) => u.role === "pm_ba").length, role: "pm_ba" },
          { label: "Business Owners", value: users.filter((u) => u.role === "business_owner").length, role: "business_owner" },
          { label: "Admins", value: users.filter((u) => u.role === "admin").length, role: "admin" },
        ].map((stat) => (
          <Card
            key={stat.role}
            className={`cursor-pointer transition-all ${roleFilter === stat.role ? "ring-2 ring-primary" : ""}`}
            onClick={() => handleRoleFilterChange(stat.role)}
          >
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
              <p className="text-2xl font-bold mt-1">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by email, name, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Role Filter */}
            <div className="w-full sm:w-48">
              <Select value={roleFilter} onValueChange={handleRoleFilterChange}>
                <SelectTrigger>
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Roles</SelectItem>
                  <SelectItem value="business_user">Business User</SelectItem>
                  <SelectItem value="pm_ba">PM / BA</SelectItem>
                  <SelectItem value="business_owner">Business Owner</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            {(roleFilter !== "all" || searchQuery) && (
              <Button variant="outline" onClick={clearFilters}>
                <X className="h-4 w-4 mr-2" />
                Clear
              </Button>
            )}

            {/* Add User Button (Placeholder) */}
            <Button disabled>
              <UserPlus className="h-4 w-4 mr-2" />
              Add User
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Error Message */}
      {error && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="pt-4 pb-4">
            <p className="text-sm text-destructive">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Users Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            Users ({filteredUsers.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mb-2" />
              <p className="text-sm">Loading users…</p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Users className="h-12 w-12 mb-3 opacity-20" />
              <p className="font-medium">No users found</p>
              <p className="text-xs mt-1">
                {searchQuery || roleFilter !== "all"
                  ? "Try adjusting your filters"
                  : "No users have been created yet"}
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="pb-3 font-medium text-muted-foreground">User</th>
                      <th className="pb-3 font-medium text-muted-foreground">Email</th>
                      <th className="pb-3 font-medium text-muted-foreground">Role</th>
                      <th className="pb-3 font-medium text-muted-foreground">Created</th>
                      <th className="pb-3 font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => {
                      const roleInfo = roleConfig[user.role];
                      return (
                        <tr key={user.id} className="border-b last:border-0 table-row-hover">
                          <td className="py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                                <span className="text-xs font-semibold text-primary">
                                  {user.displayName?.slice(0, 2).toUpperCase() ||
                                    user.email.slice(0, 2).toUpperCase()}
                                </span>
                              </div>
                              <div>
                                <p className="font-medium">
                                  {user.displayName || "No name"}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  ID: {user.id.slice(0, 8)}...
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{user.email}</span>
                            </div>
                          </td>
                          <td className="py-3">
                            {editingUserId === user.id ? (
                              <Select value={newRole} onValueChange={setNewRole}>
                                <SelectTrigger className="w-[160px] h-8">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="business_user">Business User</SelectItem>
                                  <SelectItem value="pm_ba">PM / BA</SelectItem>
                                  <SelectItem value="business_owner">Business Owner</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <Badge variant="secondary" className={roleInfo.color}>
                                {roleInfo.label}
                              </Badge>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="flex items-center gap-1.5 text-muted-foreground">
                              <Calendar className="h-3.5 w-3.5" />
                              <span className="text-xs">{formatDate(user.createdAt)}</span>
                            </div>
                          </td>
                          <td className="py-3">
                            {editingUserId === user.id ? (
                              <div className="flex gap-2">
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
                                Edit Role
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between mt-6 pt-4 border-t">
                  <p className="text-sm text-muted-foreground">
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

      {/* Info Note */}
      <Card className="bg-muted/30 border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <Shield className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium">User Management</p>
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                Users are authenticated via Firebase. New users are automatically synced to the
                database on first login. Role assignment functionality is planned for a future
                release.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
