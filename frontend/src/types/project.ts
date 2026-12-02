export type Role = "business_user" | "pm_ba" | "business_owner" | "admin";

export interface ProjectSummary {
  id: string;
  name: string;
  clientName: string | null;
  description: string | null;
  pmId: string;
  pm?: { id: string; email: string; displayName: string | null };
  brdCount?: number;
  itemCount?: number;
  completedItemCount?: number;
  openIssueCount?: number;
  memberCount?: number;
  createdAt: string;
}

export interface ProjectBrd {
  id: string;
  title: string;
  releaseName: string;
  status: "uploaded" | "processing" | "processed" | "failed";
  originalFilename: string;
  createdAt: string;
  uploaderName: string | null;
  checklistId: string | null;
  checklistStatus: "draft" | "active" | "archived" | null;
}

export interface ProjectDetail extends ProjectSummary {
  brdsByRelease: Record<string, ProjectBrd[]>;
  canManage: boolean;
}

export interface ProjectMember {
  id: string;
  email: string;
  displayName: string | null;
  role: Role;
  addedAt: string;
}

/** "Unassigned — <name>" projects are created by the migration for legacy BRDs. */
export const isUnassignedProject = (p: { name: string }) => p.name.startsWith("Unassigned — ");

export const completionPercent = (p: ProjectSummary) =>
  p.itemCount ? Math.round(((p.completedItemCount ?? 0) / p.itemCount) * 100) : 0;

export interface ChatMessage {
  id: string;
  projectId: string;
  body: string | null;
  deleted: boolean;
  author: { id: string; displayName: string | null; email: string; role: Role } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatPage {
  messages: ChatMessage[];
  serverTime: string;
  hasMore?: boolean;
  reset?: boolean;
}
