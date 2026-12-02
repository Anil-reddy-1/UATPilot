/**
 * One place that decides where each role may go, so route guards, in-app links and
 * links arriving from emails/notifications all behave the same way.
 *
 * Rule: if a user opens a page meant for another role and there is an equivalent page
 * for their own role, they're sent there. Only pages with no equivalent (e.g. admin
 * tools) show "Access denied".
 */

export type Role = "business_user" | "pm_ba" | "business_owner" | "admin";

export const homeByRole: Record<Role, string> = {
  admin: "/dashboard/admin",
  pm_ba: "/dashboard/pm-ba",
  business_owner: "/dashboard/business-owner",
  business_user: "/dashboard/business-user",
};

export function homeForRole(role: string | null | undefined): string | undefined {
  return role ? homeByRole[role as Role] : undefined;
}

/** Where `role` can open a checklist, or null when that role has no checklist page. */
export function checklistPathForRole(role: string | null | undefined, checklistId: string): string | null {
  switch (role) {
    case "pm_ba":
    case "admin":
      return `/checklist/${checklistId}/review`;
    case "business_user":
      return `/dashboard/business-user?checklist=${checklistId}`;
    default:
      return null;
  }
}

/** Where `role` can open a sign-off. */
export function signoffPathForRole(role: string | null | undefined, signoffId: string): string | null {
  switch (role) {
    case "business_owner":
      return `/dashboard/business-owner/signoff/${signoffId}`;
    case "pm_ba":
    case "admin":
      return `/dashboard/pm-ba/signoff/${signoffId}`;
    default:
      return null;
  }
}

/**
 * The page `role` should see instead of `pathname` (a page it isn't allowed on),
 * or null when there is no equivalent and "Access denied" is the right answer.
 */
export function equivalentPathForRole(pathname: string, role: string | null | undefined): string | null {
  if (!role) return null;
  const home = homeForRole(role);
  let m: RegExpMatchArray | null;

  if ((m = pathname.match(/^\/dashboard\/(?:pm-ba|business-owner)\/signoff\/([^/]+)\/?$/))) {
    return signoffPathForRole(role, m[1]) ?? home ?? null;
  }
  if (/^\/dashboard\/(?:pm-ba|business-owner)\/signoffs\/?$/.test(pathname)) {
    if (role === "business_owner") return "/dashboard/business-owner/signoffs";
    if (role === "pm_ba" || role === "admin") return "/dashboard/pm-ba/signoffs";
    return home ?? null;
  }
  if ((m = pathname.match(/^\/checklist\/([^/]+)\/review\/?$/))) {
    return checklistPathForRole(role, m[1]) ?? home ?? null;
  }
  if (pathname === "/dashboard/business-user/notifications") return "/notifications";

  // Another role's dashboard area (but never admin tools): fall back to your own dashboard.
  if (pathname.startsWith("/dashboard/") && !pathname.startsWith("/dashboard/admin")) {
    return home ?? null;
  }
  return null;
}
