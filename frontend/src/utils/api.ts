import { auth } from "../firebase";
import { apiErrorMessage } from "./apiError";

const API_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:4001";

/** Fields the PM can edit on a checklist item (PATCH /checklist-items/:id). */
export interface ChecklistItemUpdate {
  description?: string;
  sourceAcReference?: string | null;
  dueAt?: string | null;
  groupId?: string | null;
}

/** `?a=1&b=2` from defined values, or "" when there are none. */
function queryString(params?: Record<string, string | number | undefined>): string {
  if (!params) return "";
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) q.set(key, String(value));
  }
  const qs = q.toString();
  return qs ? `?${qs}` : "";
}

async function fetchWithAuth(endpoint: string, options: RequestInit = {}) {
  const user = auth.currentUser;
  let token = "";

  if (user) {
    token = await user.getIdToken();
  }

  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(apiErrorMessage(errorData, response.statusText));
  }

  return response.json();
}

async function fetchWithAuthMultipart(endpoint: string, formData: FormData) {
  const user = auth.currentUser;
  let token = "";

  if (user) {
    token = await user.getIdToken();
  }

  const headers: HeadersInit = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  // Don't set Content-Type - browser will set it with boundary for multipart/form-data

  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "POST",
    headers,
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(apiErrorMessage(errorData, response.statusText));
  }

  return response.json();
}

const projectQuery = (projectId?: string | null) => (projectId ? `?project_id=${encodeURIComponent(projectId)}` : "");

export const api = {
  // User endpoints
  syncUser: (data?: { displayName?: string }) =>
    fetchWithAuth("/api/users/sync", {
      method: "POST",
      ...(data ? { body: JSON.stringify(data) } : {}),
    }),
  getMe: () => fetchWithAuth("/api/users/me", { method: "GET" }),
  updateMyProfile: (data: { displayName: string }) =>
    fetchWithAuth("/api/users/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  updateUserRole: (id: string, role: string) => 
    fetchWithAuth(`/api/users/${id}/role`, { 
      method: "PATCH", 
      body: JSON.stringify({ role }) 
    }),

  // Notification endpoints
  // User-to-user email
  getMessageRecipients: () => fetchWithAuth("/api/v1/messages/recipients"),
  getSentMessages: () => fetchWithAuth("/api/v1/messages/sent"),
  sendMessage: (recipientIds: string[], subject: string, body: string) =>
    fetchWithAuth("/api/v1/messages", {
      method: "POST",
      body: JSON.stringify({ recipient_ids: recipientIds, subject, body }),
    }),
  getNotifications: (params?: { limit?: number; offset?: number }) => 
    fetchWithAuth(`/api/v1/notifications${queryString(params)}`, { method: "GET" }),
  markNotificationRead: (id: string) => 
    fetchWithAuth(`/api/v1/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => 
    fetchWithAuth("/api/v1/notifications/read-all", { method: "PATCH" }),
  
  // Stats endpoints
  getAdminStats: () => fetchWithAuth("/api/v1/stats/admin", { method: "GET" }),
  getPmBaStats: (projectId?: string | null) =>
    fetchWithAuth(`/api/v1/stats/pm-ba${projectQuery(projectId)}`, { method: "GET" }),
  getBusinessOwnerStats: (projectId?: string | null) =>
    fetchWithAuth(`/api/v1/stats/business-owner${projectQuery(projectId)}`, { method: "GET" }),
  getBusinessUserStats: (projectId?: string | null) =>
    fetchWithAuth(`/api/v1/stats/business-user${projectQuery(projectId)}`, { method: "GET" }),

  // Project endpoints
  getProjects: () => fetchWithAuth("/api/v1/projects"),
  getProject: (id: string) => fetchWithAuth(`/api/v1/projects/${id}`),
  createProject: (body: { name: string; client_name?: string; description?: string }) =>
    fetchWithAuth("/api/v1/projects", { method: "POST", body: JSON.stringify(body) }),
  updateProject: (id: string, body: { name?: string; client_name?: string | null; description?: string | null; pm_id?: string }) =>
    fetchWithAuth(`/api/v1/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  getProjectMembers: (id: string) => fetchWithAuth(`/api/v1/projects/${id}/members`),
  addProjectMembers: (id: string, userIds: string[]) =>
    fetchWithAuth(`/api/v1/projects/${id}/members`, { method: "POST", body: JSON.stringify({ userIds }) }),
  removeProjectMember: (id: string, userId: string) =>
    fetchWithAuth(`/api/v1/projects/${id}/members/${userId}`, { method: "DELETE" }),
  getProjectMessages: (id: string, params: { before?: string; after?: string; limit?: number } = {}) => {
    const q = new URLSearchParams();
    if (params.before) q.set("before", params.before);
    if (params.after) q.set("after", params.after);
    if (params.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return fetchWithAuth(`/api/v1/projects/${id}/messages${qs ? `?${qs}` : ""}`);
  },
  postProjectMessage: (id: string, body: string) =>
    fetchWithAuth(`/api/v1/projects/${id}/messages`, { method: "POST", body: JSON.stringify({ body }) }),
  markProjectChatRead: (id: string) =>
    fetchWithAuth(`/api/v1/projects/${id}/messages/read`, { method: "POST" }),
  getChatUnread: () => fetchWithAuth("/api/v1/chat/unread"),
  deleteProjectMessage: (id: string, messageId: string) =>
    fetchWithAuth(`/api/v1/projects/${id}/messages/${messageId}`, { method: "DELETE" }),
  moveBrd: (brdId: string, projectId: string) =>
    fetchWithAuth(`/api/v1/brds/${brdId}/project`, { method: "PATCH", body: JSON.stringify({ project_id: projectId }) }),

  // BRD endpoints
  uploadBrd: (formData: FormData) => fetchWithAuthMultipart("/api/v1/brds", formData),
  getBrds: (params?: { page?: number; limit?: number; status?: string; release_name?: string; project_id?: string | null }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    if (params?.status) query.set("status", params.status);
    if (params?.release_name) query.set("release_name", params.release_name);
    if (params?.project_id) query.set("project_id", params.project_id);
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/brds${queryString ? `?${queryString}` : ""}`);
  },
  getBrd: (id: string) => fetchWithAuth(`/api/v1/brds/${id}`),
  deleteBrd: (id: string) => fetchWithAuth(`/api/v1/brds/${id}`, { method: "DELETE" }),
  generateChecklist: (brdId: string) => fetchWithAuth(`/api/v1/brds/${brdId}/generate-checklist`, { method: "POST" }),

  // Checklist endpoints
  getChecklist: (id: string) => fetchWithAuth(`/api/v1/checklists/${id}`),
  updateChecklistStatus: (id: string, status: string) =>
    fetchWithAuth(`/api/v1/checklists/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  updateChecklistItem: (id: string, data: ChecklistItemUpdate) =>
    fetchWithAuth(`/api/v1/checklist-items/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  deleteChecklistItem: (id: string) =>
    fetchWithAuth(`/api/v1/checklist-items/${id}`, { method: "DELETE" }),
  
  // Checklist assignment & status endpoints (FR-003, FR-004)
  assignChecklistItem: (id: string, assigned_to: string) =>
    fetchWithAuth(`/api/v1/checklist-items/${id}/assign`, {
      method: "PATCH",
      body: JSON.stringify({ assigned_to }),
    }),
  updateChecklistItemStatus: (id: string, status: string, comment?: string) =>
    fetchWithAuth(`/api/v1/checklist-items/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, comment }),
    }),
  /** Attach a screenshot (PNG/JPG/WebP/GIF, up to 5 MB) as evidence for a test. */
  uploadChecklistItemEvidence: (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return fetchWithAuthMultipart(`/api/v1/checklist-items/${id}/evidence`, form);
  },
  /** A test's screenshot as a Blob (the endpoint needs auth, so it can't be a plain <img src>). */
  getChecklistItemEvidence: async (id: string): Promise<Blob> => {
    const token = auth.currentUser ? await auth.currentUser.getIdToken() : "";
    const response = await fetch(`${API_URL}/api/v1/checklist-items/${id}/evidence`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(apiErrorMessage(errorData, response.statusText));
    }
    return response.blob();
  },
  addChecklistItem: (
    checklistId: string,
    body: { description: string; sourceAcReference?: string; dueAt?: string; groupId?: string; assignedTo?: string }
  ) => fetchWithAuth(`/api/v1/checklists/${checklistId}/items`, { method: "POST", body: JSON.stringify(body) }),

  // Checklist groups
  getChecklistGroups: (checklistId: string) => fetchWithAuth(`/api/v1/checklists/${checklistId}/groups`),
  createChecklistGroup: (checklistId: string, body: { name: string; description?: string }) =>
    fetchWithAuth(`/api/v1/checklists/${checklistId}/groups`, { method: "POST", body: JSON.stringify(body) }),
  updateChecklistGroup: (groupId: string, body: { name?: string; description?: string }) =>
    fetchWithAuth(`/api/v1/checklist-groups/${groupId}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteChecklistGroup: (groupId: string) => fetchWithAuth(`/api/v1/checklist-groups/${groupId}`, { method: "DELETE" }),
  assignUserToGroup: (groupId: string, userId: string) =>
    fetchWithAuth(`/api/v1/checklist-groups/${groupId}/assign-user`, { method: "POST", body: JSON.stringify({ user_id: userId }) }),
  removeUserFromGroup: (groupId: string, userId: string) =>
    fetchWithAuth(`/api/v1/checklist-groups/${groupId}/users/${userId}`, { method: "DELETE" }),
  bulkAssignGroup: (groupId: string) =>
    fetchWithAuth(`/api/v1/checklist-groups/${groupId}/bulk-assign`, { method: "POST", body: JSON.stringify({}) }),

  getChecklistProgress: (id: string) => fetchWithAuth(`/api/v1/checklists/${id}/progress`),
  
  // My Items endpoint for business users
  getMyItems: (params?: { status?: string; checklistId?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.checklistId) query.set("checklistId", params.checklistId);
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/my-items${queryString ? `?${queryString}` : ""}`);
  },
  
  // User management endpoints
  getUsers: (params?: { page?: number; limit?: number; role?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    if (params?.role) query.set("role", params.role);
    const queryString = query.toString();
    return fetchWithAuth(`/api/users${queryString ? `?${queryString}` : ""}`);
  },

  // Checklists list endpoint
  getChecklists: (params?: { page?: number; limit?: number; status?: string; release_name?: string; project_id?: string | null }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    if (params?.status) query.set("status", params.status);
    if (params?.release_name) query.set("release_name", params.release_name);
    if (params?.project_id) query.set("project_id", params.project_id);
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/checklists${queryString ? `?${queryString}` : ""}`);
  },

  // Signoffs list endpoint
  getSignoffs: (params?: { page?: number; limit?: number; status?: string; checklistId?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    if (params?.status) query.set("status", params.status);
    if (params?.checklistId) query.set("checklistId", params.checklistId);
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/signoffs${queryString ? `?${queryString}` : ""}`);
  },

  // Issue endpoints (FR-006, FR-007)
  reportIssue: (checklistItemId: string, data: { description: string; severity: string }) =>
    fetchWithAuth(`/api/v1/checklist-items/${checklistItemId}/issues`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getIssues: (params?: { status?: string; severity?: string; checklist_item_id?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set("status", params.status);
    if (params?.severity) query.set("severity", params.severity);
    if (params?.checklist_item_id) query.set("checklist_item_id", params.checklist_item_id);
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/issues${queryString ? `?${queryString}` : ""}`);
  },
  enhanceIssue: (text: string) => 
    fetchWithAuth("/api/v1/issues/enhance", {
      method: "POST",
      body: JSON.stringify({ text })
    }),
  resolveIssue: (id: string, body: { status: "resolved" | "closed"; resolution_note: string }) =>
    fetchWithAuth(`/api/v1/issues/${id}/status`, { method: "PATCH", body: JSON.stringify(body) }),
  retryJiraSync: (id: string) => fetchWithAuth(`/api/v1/issues/${id}/retry-jira-sync`, { method: "POST" }),
  getIssue: (id: string) => fetchWithAuth(`/api/v1/issues/${id}`),
  getChecklistItemIssues: (checklistItemId: string) =>
    fetchWithAuth(`/api/v1/checklist-items/${checklistItemId}/issues`),

  // Signoff endpoints (FR-009, FR-010)
  generateSignoff: (checklistId: string) =>
    fetchWithAuth(`/api/v1/checklists/${checklistId}/generate-signoff`, { method: "POST" }),
  getSignoff: (id: string) => fetchWithAuth(`/api/v1/signoffs/${id}`),
  decideSignoff: (id: string, decision: "approved" | "rejected", rejection_reason?: string) =>
    fetchWithAuth(`/api/v1/signoffs/${id}/decision`, {
      method: "PATCH",
      body: JSON.stringify({ decision, rejection_reason }),
    }),

  // Audit log endpoints (FR-011)
  getAuditLogs: (params?: {
    entity_type?: string;
    entity_id?: string;
    action?: string;
    actor_id?: string;
    brd_id?: string;
    q?: string;
    start_date?: string;
    end_date?: string;
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.entity_type) query.set("entity_type", params.entity_type);
    if (params?.entity_id) query.set("entity_id", params.entity_id);
    if (params?.action) query.set("action", params.action);
    if (params?.actor_id) query.set("actor_id", params.actor_id);
    if (params?.brd_id) query.set("brd_id", params.brd_id);
    if (params?.q) query.set("q", params.q);
    if (params?.start_date) query.set("start_date", params.start_date);
    if (params?.end_date) query.set("end_date", params.end_date);
    if (params?.page) query.set("page", params.page.toString());
    if (params?.limit) query.set("limit", params.limit.toString());
    const queryString = query.toString();
    return fetchWithAuth(`/api/v1/audit-logs${queryString ? `?${queryString}` : ""}`);
  },
  getAuditLogFilters: () => ({
    actions: fetchWithAuth("/api/v1/audit-logs/filters/actions"),
    entityTypes: fetchWithAuth("/api/v1/audit-logs/filters/entity-types"),
    brds: fetchWithAuth("/api/v1/audit-logs/filters/brds"),
  }),

  // Health check endpoint
  getHealth: () => fetchWithAuth("/api/v1/health"),
  getJiraWebhookStatus: () => fetchWithAuth("/api/v1/webhooks/jira/status"),
};
