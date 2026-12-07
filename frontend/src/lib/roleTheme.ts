import type { Role } from "./access";

export interface RoleThemeMeta {
  role: Role;
  label: string;
  shortLabel: string;
  pillarTitle: string;
  tagline: string;
  description: string;
  /** Primary hex used for charts, previews, and hero gradients */
  hex: string;
  /** Deeper shade for hover/gradients */
  hexDark: string;
  /** Soft tint background hex */
  softHex: string;
  /** Tailwind classes matching the role's CSS theme tokens */
  badgeClass: string;
  avatarClass: string;
  dotClass: string;
  ringClass: string;
  softBgClass: string;
  textClass: string;
  borderClass: string;
  responsibilities: string[];
  permissions: string[];
  dashboardRoute: string;
}

/**
 * Unified, interrelated color identity for UATPilot's four user roles.
 * All four share the same neutral white canvas, Geist typography, and fixed
 * status palette (Passed, In progress, Blocked, Issue raised), while wearing
 * distinct primary accents calibrated at matched perceptual weight.
 */
export const ROLE_THEMES: Record<Role, RoleThemeMeta> = {
  business_user: {
    role: "business_user",
    label: "Business user",
    shortLabel: "BUSINESS USER",
    pillarTitle: "UAT Execution & Evidence",
    tagline: "Plain-English validation without QA jargon",
    description:
      "Execute assigned UAT checklist items in staging, upload visual evidence screenshots, update status transitions, and log issues directly to Jira.",
    hex: "#059669",
    hexDark: "#047857",
    softHex: "#ECFDF5",
    badgeClass:
      "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300",
    avatarClass: "bg-emerald-600 text-white",
    dotClass: "bg-emerald-500",
    ringClass: "ring-emerald-500/25",
    softBgClass: "bg-emerald-50/70 dark:bg-emerald-950/30",
    textClass: "text-emerald-700 dark:text-emerald-300",
    borderClass: "border-emerald-200 dark:border-emerald-800",
    responsibilities: [
      "Execute assigned UAT checklist items",
      "Update status: Not started → In progress → Passed / Blocked",
      "Attach testing evidence screenshots & comments",
      "Report issues that auto-create Jira tickets",
    ],
    permissions: [
      "View and update assigned checklist items only",
      "Report UAT issues linked to checklist items",
      "View linked Jira uat-origin issues",
    ],
    dashboardRoute: "/dashboard/business-user",
  },
  pm_ba: {
    role: "pm_ba",
    label: "PM / BA",
    shortLabel: "PM / BA",
    pillarTitle: "AI Checklist Orchestration",
    tagline: "From raw BRD to structured UAT in seconds",
    description:
      "Upload BRDs, generate source-traceable checklists via Google Gemini AI, assign tests to business users, monitor release velocity, and request sign-off.",
    hex: "#2563EB",
    hexDark: "#1D4ED8",
    softHex: "#EFF6FF",
    badgeClass:
      "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300",
    avatarClass: "bg-blue-600 text-white",
    dotClass: "bg-blue-500",
    ringClass: "ring-blue-500/25",
    softBgClass: "bg-blue-50/70 dark:bg-blue-950/30",
    textClass: "text-blue-700 dark:text-blue-300",
    borderClass: "border-blue-200 dark:border-blue-800",
    responsibilities: [
      "Upload BRDs (PDF, DOCX, TXT, MD) per project release",
      "Generate & refine Gemini AI UAT checklists",
      "Group & assign items with due dates & Brevo reminders",
      "Track progress and initiate BR-001 sign-off summaries",
    ],
    permissions: [
      "Create projects & manage project members",
      "Upload BRDs, edit checklists & assign testers",
      "Resolve issues manually when Jira sync is offline",
    ],
    dashboardRoute: "/dashboard/pm-ba",
  },
  business_owner: {
    role: "business_owner",
    label: "Business owner",
    shortLabel: "BUSINESS OWNER",
    pillarTitle: "Release Sign-Off & Governance",
    tagline: "Human-in-the-loop release approval",
    description:
      "Review real-time release readiness in a clean read-only window, inspect Gemini AI sign-off summaries, and issue the final auditable approval or rejection.",
    hex: "#7C3AED",
    hexDark: "#6D28D9",
    softHex: "#F5F3FF",
    badgeClass:
      "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300",
    avatarClass: "bg-violet-600 text-white",
    dotClass: "bg-violet-500",
    ringClass: "ring-violet-500/25",
    softBgClass: "bg-violet-50/70 dark:bg-violet-950/30",
    textClass: "text-violet-700 dark:text-violet-300",
    borderClass: "border-violet-200 dark:border-violet-800",
    responsibilities: [
      "Monitor release completion across projects (read-only)",
      "Verify BR-001 readiness before release sign-off",
      "Review AI-generated completion & issue summaries",
      "Provide final human approval or rejection with reason",
    ],
    permissions: [
      "View all assigned project checklists (read-only)",
      "Approve or reject release sign-offs (BR-002)",
      "Inspect release audit trails and evidence",
    ],
    dashboardRoute: "/dashboard/business-owner",
  },
  admin: {
    role: "admin",
    label: "Admin",
    shortLabel: "ADMIN",
    pillarTitle: "Platform Control & Compliance",
    tagline: "Users, integrations, and immutable audit logs",
    description:
      "Govern role assignments across all projects, configure Gemini AI, Jira webhooks, Brevo email, and Firebase Auth, and audit every timestamped action.",
    hex: "#C2610C",
    hexDark: "#9A3412",
    softHex: "#FFF7ED",
    badgeClass:
      "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300",
    avatarClass: "bg-amber-700 text-white",
    dotClass: "bg-amber-600",
    ringClass: "ring-amber-500/25",
    softBgClass: "bg-amber-50/70 dark:bg-amber-950/30",
    textClass: "text-amber-800 dark:text-amber-300",
    borderClass: "border-amber-200 dark:border-amber-800",
    responsibilities: [
      "Assign and manage user roles across the organization",
      "Configure Jira webhooks, Gemini AI, Brevo & Cloudinary",
      "Monitor PostgreSQL, Redis, and Firebase health",
      "Inspect complete timestamped compliance audit logs",
    ],
    permissions: [
      "Full platform visibility across projects & users",
      "Configure system integrations & webhook secrets",
      "Hand over project ownership between PM/BAs",
    ],
    dashboardRoute: "/dashboard/admin",
  },
};

export const ROLE_ORDER: Role[] = [
  "business_user",
  "pm_ba",
  "business_owner",
  "admin",
];

export function getRoleTheme(role: string | null | undefined): RoleThemeMeta {
  if (role && role in ROLE_THEMES) {
    return ROLE_THEMES[role as Role];
  }
  return ROLE_THEMES.pm_ba;
}
