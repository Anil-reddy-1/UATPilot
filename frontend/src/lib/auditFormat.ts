/**
 * Turns raw audit log rows into plain-language sentences for the admin log.
 * Each formatter answers: who did what, to which thing, and what changed.
 */

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor?: { id?: string; email: string; displayName: string | null; role?: string } | null;
  context?: {
    entityLabel: string | null;
    brdId?: string | null;
    brdTitle: string | null;
    releaseName: string | null;
    projectName: string | null;
  };
  people?: Record<string, string>;
  projects?: Record<string, string>;
}

/** add = something created, change = edited, remove = deleted/rejected,
 *  approve = sign-off approved, alert = something went wrong, system = automatic. */
export type AuditTone = "add" | "change" | "remove" | "approve" | "alert" | "system";

/** A sentence piece: plain text, or a name/thing shown with emphasis. */
export type Segment = string | { strong: string };

export interface AuditChange {
  label: string;
  from?: string | null;
  to?: string | null;
}

export interface AuditNote {
  label: string;
  value: string;
  href?: string;
}

export interface FormattedAudit {
  tone: AuditTone;
  /** Sentence after the actor's name, e.g. ["marked ", {strong: "Login"}, " as Completed"]. */
  sentence: Segment[];
  changes: AuditChange[];
  notes: AuditNote[];
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  pm_ba: "PM / BA",
  business_owner: "Business owner",
  business_user: "Business user",
};

const VALUE_LABELS: Record<string, string> = {
  in_progress: "In progress",
  issue_raised: "Issue raised",
  pm_ba: "PM / BA",
  business_owner: "Business owner",
  business_user: "Business user",
  sync_pending: "Waiting to sync",
};

const FIELD_LABELS: Record<string, string> = {
  description: "Description",
  dueAt: "Due date",
  due_at: "Due date",
  assignedTo: "Assignee",
  assigned_to: "Assignee",
  groupId: "Group",
  sourceAcReference: "Acceptance criterion",
  source_ac_reference: "Acceptance criterion",
  status: "Status",
  name: "Name",
  clientName: "Client",
  client_name: "Client",
  displayName: "Display name",
  display_name: "Display name",
  role: "Role",
};

export function humanize(value: unknown): string {
  if (value === null || value === undefined || value === "") return "none";
  const s = String(value);
  if (VALUE_LABELS[s]) return VALUE_LABELS[s];
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  const spaced = s.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const roleLabel = (role?: string | null) => (role ? ROLE_LABELS[role] || humanize(role) : "");

const fieldLabel = (f: string) => FIELD_LABELS[f] || humanize(f.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());

const fieldList = (fields: unknown): string =>
  Array.isArray(fields) && fields.length ? fields.map((f) => fieldLabel(String(f)).toLowerCase()).join(", ") : "";

export function actorName(log: AuditLogEntry): string {
  if (log.actor) return log.actor.displayName || log.actor.email;
  if (log.actorId) return "A deleted user";
  return "UATPilot";
}

/** Best readable name for the thing the entry is about. */
function thing(log: AuditLogEntry, fallbackKeys: string[] = []): string {
  const m = log.metadata || {};
  if (log.context?.entityLabel) {
    // Issue bodies often open with a boilerplate "Issue Description" heading.
    return log.entityType === "issue"
      ? log.context.entityLabel.replace(/^((?:[A-Z][A-Z0-9]*-\d+: )?)Issue Description\s*/i, "$1")
      : log.context.entityLabel;
  }
  for (const k of fallbackKeys) if (typeof m[k] === "string" && m[k]) return m[k] as string;
  return `a ${humanize(log.entityType).toLowerCase()} that no longer exists`;
}

function person(log: AuditLogEntry, id: unknown, email?: unknown): string {
  if (typeof id === "string" && log.people?.[id]) return log.people[id];
  if (typeof email === "string" && email) return email;
  return id ? "a removed user" : "nobody";
}

function project(log: AuditLogEntry, id: unknown): string {
  return (typeof id === "string" && log.projects?.[id]) || "a deleted project";
}

const s = (strong: string): Segment => ({ strong });
const plural = (n: unknown, word: string) => `${n ?? 0} ${word}${Number(n) === 1 ? "" : "s"}`;

type Formatter = (log: AuditLogEntry, m: Record<string, unknown>) => Partial<FormattedAudit> & { sentence: Segment[] };

const FORMATTERS: Record<string, Formatter> = {
  // ── BRDs ─────────────────────────────────────────────
  "brd.uploaded": (log, m) => {
    const failed = m.extractionSuccess === false;
    return {
      tone: failed ? "alert" : "add",
      sentence: ["uploaded the BRD ", s(thing(log, ["title"]))],
      notes: [
        { label: "File", value: String(m.originalFilename ?? "") },
        ...(failed ? [{ label: "Text extraction failed", value: String(m.extractionError ?? "Unknown error") }] : []),
      ],
    };
  },
  "brd.deleted": (log, m) => ({
    tone: "remove",
    sentence: ["deleted the BRD ", s(String(m.title ?? thing(log)))],
    notes: m.originalFilename ? [{ label: "File", value: String(m.originalFilename) }] : [],
  }),
  "brd.moved": (log, m) => ({
    tone: "change",
    sentence: ["moved the BRD ", s(thing(log)), " to another project"],
    changes: [{ label: "Project", from: project(log, m.from), to: project(log, m.to) }],
    notes: Array.isArray(m.unassigned_item_ids) && m.unassigned_item_ids.length
      ? [{ label: "Unassigned", value: `${plural(m.unassigned_item_ids.length, "item")} whose tester isn't in the new project` }]
      : [],
  }),

  // ── Projects ─────────────────────────────────────────
  "project.created": (log, m) => ({ tone: "add", sentence: ["created the project ", s(String(m.name ?? thing(log)))] }),
  "project.updated": (log, m) => ({
    tone: "change",
    sentence: ["edited the project ", s(thing(log))],
    notes: fieldList(m.updated_fields) ? [{ label: "Changed", value: fieldList(m.updated_fields) }] : [],
  }),
  "project.pm_changed": (log, m) => ({
    tone: "change",
    sentence: ["made ", s(person(log, m.to)), " the PM of ", s(thing(log))],
    changes: [{ label: "PM", from: person(log, m.from), to: person(log, m.to) }],
  }),
  "project.member_added": (log, m) => {
    const ids = Array.isArray(m.user_ids) ? m.user_ids : [];
    const names = ids.map((id) => person(log, id));
    return {
      tone: "add",
      sentence: ["added ", s(names.length <= 3 ? names.join(", ") || "members" : plural(names.length, "member")), " to ", s(thing(log))],
      notes: names.length > 3 ? [{ label: "Members", value: names.join(", ") }] : [],
    };
  },
  "project.member_removed": (log, m) => ({
    tone: "remove",
    sentence: ["removed ", s(person(log, m.user_id)), " from ", s(thing(log))],
    notes: Array.isArray(m.unassigned_item_ids) && m.unassigned_item_ids.length
      ? [{ label: "Unassigned", value: `${plural(m.unassigned_item_ids.length, "item")} they were testing` }]
      : [],
  }),

  // ── Checklists ───────────────────────────────────────
  "checklist.generated": (log, m) => ({
    tone: "system",
    sentence: ["generated a checklist of ", s(plural(m.item_count, "item")), " for ", s(thing(log))],
    notes: [
      ...(m.triggered_by ? [{ label: "Requested by", value: person(log, m.triggered_by) }] : []),
      ...(m.model ? [{ label: "AI model", value: String(m.model) + (m.from_cache ? " (reused earlier result)" : "") }] : []),
    ],
  }),
  "checklist.status_changed": (log, m) => ({
    tone: "change",
    sentence: ["set the checklist ", s(thing(log)), " to ", s(humanize(m.new_status))],
    changes: [{ label: "Status", from: humanize(m.old_status), to: humanize(m.new_status) }],
  }),
  "checklist.updated": (log, m) => ({
    tone: "change",
    sentence: ["edited the checklist ", s(thing(log))],
    notes: fieldList(m.updated_fields) ? [{ label: "Changed", value: fieldList(m.updated_fields) }] : [],
  }),

  // ── Checklist items ──────────────────────────────────
  "checklist_item.created": (log, m) => ({ tone: "add", sentence: ["added the test ", s(String(m.description ?? thing(log)))] }),
  "checklist_item.deleted": (log, m) => ({ tone: "remove", sentence: ["deleted the test ", s(String(m.description ?? thing(log)))] }),
  "checklist_item.updated": (log, m) => {
    const changed = (m.changed && typeof m.changed === "object" ? m.changed : {}) as Record<string, { from?: unknown; to?: unknown }>;
    const changes = Object.entries(changed).map(([field, v]) => {
      const isPerson = /assigned/i.test(field);
      return {
        label: fieldLabel(field),
        from: isPerson ? person(log, v?.from) : humanize(v?.from),
        to: isPerson ? person(log, v?.to) : humanize(v?.to),
      };
    });
    return {
      tone: "change",
      sentence: ["edited the test ", s(thing(log))],
      changes,
      notes: !changes.length && fieldList(m.updated_fields) ? [{ label: "Changed", value: fieldList(m.updated_fields) }] : [],
    };
  },
  "checklist_item.assigned": (log, m) => ({
    tone: "change",
    sentence: ["assigned ", s(thing(log)), " to ", s(person(log, m.assigned_to, m.assigned_to_email))],
    changes: m.previous_assignee ? [{ label: "Tester", from: person(log, m.previous_assignee), to: person(log, m.assigned_to, m.assigned_to_email) }] : [],
  }),
  "checklist_item.status_changed": (log, m) => {
    const notes: AuditNote[] = [];
    if (m.comment) notes.push({ label: "Comment", value: String(m.comment) });
    if (m.evidence_url) notes.push({ label: "Evidence", value: String(m.evidence_url), href: String(m.evidence_url) });
    if (m.reason === "jira_issue_reopened") notes.push({ label: "Why", value: "Its Jira issue was reopened" });
    const tone: AuditTone = m.new_status === "completed" ? "approve" : m.new_status === "issue_raised" || m.new_status === "blocked" ? "alert" : "change";
    return {
      tone: log.actorId ? tone : "system",
      sentence: ["marked ", s(thing(log)), " as ", s(humanize(m.new_status))],
      changes: [{ label: "Status", from: humanize(m.old_status), to: humanize(m.new_status) }],
      notes,
    };
  },
  "message.sent": (log, m) => {
    const ids = Array.isArray(m.recipient_ids) ? m.recipient_ids : [];
    const names = ids.map((id) => person(log, id));
    return {
      tone: m.failed ? "alert" : "add",
      sentence: ["emailed ", s(names.length <= 3 ? names.join(", ") || plural(m.recipient_count, "person") : plural(names.length, "person")), ": ", s(String(m.subject ?? ""))],
      notes: m.failed ? [{ label: "Failed", value: `${m.failed} of ${m.recipient_count} not delivered` }] : [],
    };
  },
  "checklist_item.evidence_uploaded": (log, m) => ({
    tone: "add",
    sentence: [m.replaced ? "replaced the screenshot on " : "attached a screenshot to ", s(thing(log))],
  }),
  "checklist_item.status_reverted": (log, m) => ({
    tone: "system",
    sentence: ["moved ", s(thing(log)), " back to ", s(humanize(m.newStatus))],
    changes: [{ label: "Status", from: humanize(m.oldStatus), to: humanize(m.newStatus) }],
    notes: m.reason === "all_issues_resolved" ? [{ label: "Why", value: "All of its issues were resolved" }] : [],
  }),

  // ── Groups ───────────────────────────────────────────
  "checklist_group.created": (log, m) => ({ tone: "add", sentence: ["created the group ", s(String(m.group_name ?? thing(log)))] }),
  "checklist_group.updated": (log, m) => ({
    tone: "change",
    sentence: ["edited the group ", s(thing(log))],
    notes: fieldList(m.updated_fields) ? [{ label: "Changed", value: fieldList(m.updated_fields) }] : [],
  }),
  "checklist_group.deleted": (log, m) => ({ tone: "remove", sentence: ["deleted the group ", s(String(m.group_name ?? thing(log)))] }),
  "checklist_group.user_assigned": (log, m) => ({
    tone: "add",
    sentence: ["added ", s(person(log, m.user_id, m.user_email)), " to the group ", s(String(m.group_name ?? thing(log)))],
  }),
  "checklist_group.user_removed": (log, m) => ({
    tone: "remove",
    sentence: ["removed ", s(person(log, m.user_id)), " from the group ", s(String(m.group_name ?? thing(log)))],
  }),
  "checklist_group.items_assigned": (log, m) => ({
    tone: "change",
    sentence: ["put ", s(plural(m.item_count, "test")), " into the group ", s(String(m.group_name ?? thing(log)))],
  }),
  "checklist_group.items_removed": (log, m) => ({
    tone: "change",
    sentence: ["took ", s(plural(m.item_count, "test")), " out of the group ", s(String(m.group_name ?? thing(log)))],
  }),
  "checklist_group.bulk_assigned": (log, m) => ({
    tone: "change",
    sentence: ["shared ", s(plural(m.item_count, "test")), " in ", s(String(m.group_name ?? thing(log))), " among ", s(plural(m.user_count, "tester"))],
  }),

  // ── Issues ───────────────────────────────────────────
  "issue.reported": (log, m) => ({
    tone: "alert",
    sentence: ["reported a ", s(humanize(m.severity).toLowerCase()), " severity issue: ", s(thing(log))],
    notes: m.jiraIssueKey ? [{ label: "Jira", value: String(m.jiraIssueKey) }] : [],
  }),
  "issue.jira_created": (log, m) => ({
    tone: "system",
    sentence: ["opened Jira ticket ", s(String(m.jiraIssueKey ?? "")), " for ", s(thing(log))],
    notes: m.manual_retry ? [{ label: "Note", value: "Created on a manual retry" }] : [],
  }),
  "issue.jira_sync_failed": (log, m) => ({
    tone: "alert",
    sentence: ["couldn't open a Jira ticket for ", s(thing(log))],
    notes: [{ label: "Error", value: String(m.error ?? "Unknown error") }],
  }),
  "issue.jira_sync_retried": (log, m) => ({
    tone: m.new_sync_status === "failed" ? "alert" : "change",
    sentence: ["retried the Jira sync for ", s(thing(log))],
    changes: [{ label: "Sync", from: humanize(m.previous_sync_status), to: humanize(m.new_sync_status) }],
    notes: m.sync_error ? [{ label: "Error", value: String(m.sync_error) }] : [],
  }),
  "issue.status_synced": (log, m) => ({
    tone: "system",
    sentence: ["updated ", s(thing(log)), " to ", s(humanize(m.newStatus)), " from Jira"],
    changes: [{ label: "Status", from: humanize(m.oldStatus), to: humanize(m.newStatus) }],
    notes: m.jiraStatus ? [{ label: "Jira status", value: String(m.jiraStatus) }] : [],
  }),
  "issue.resolved_manually": (log, m) => ({
    tone: "approve",
    sentence: ["resolved the issue ", s(thing(log))],
    changes: [{ label: "Status", from: humanize(m.oldStatus), to: humanize(m.newStatus) }],
    notes: m.resolutionNote ? [{ label: "Resolution", value: String(m.resolutionNote) }] : [],
  }),
  "issue.reopened": (log, m) => ({
    tone: "alert",
    sentence: ["reopened ", s(thing(log)), " because it was reopened in Jira"],
    changes: [{ label: "Status", from: humanize(m.previousStatus), to: "Open" }],
  }),
  "issue.reopened_after_signoff": (log) => ({
    tone: "alert",
    sentence: ["flagged that ", s(thing(log)), " was reopened after sign-off"],
  }),
  "issue.jira_deleted": (_log, m) => ({
    tone: "alert",
    sentence: ["noticed Jira ticket ", s(String(m.jiraIssueKey ?? "")), " was deleted. The issue stays open."],
  }),

  // ── Sign-offs ────────────────────────────────────────
  "signoff.generated": (log, m) => {
    const c = (m.completionStats || {}) as Record<string, unknown>;
    const i = (m.issueStats || {}) as Record<string, unknown>;
    return {
      tone: "add",
      sentence: ["prepared the sign-off report for ", s(String(m.releaseName ?? log.context?.releaseName ?? "a release"))],
      notes: [
        ...(c.total !== undefined ? [{ label: "Tests passed", value: `${c.completed ?? 0} of ${c.total}` }] : []),
        ...(i.total !== undefined ? [{ label: "Issues", value: `${i.total} total, ${i.open ?? 0} open` }] : []),
      ],
    };
  },
  "signoff.decided": (log, m) => ({
    tone: m.decision === "approved" ? "approve" : "remove",
    sentence: [m.decision === "approved" ? "approved" : "rejected", " the sign-off for ", s(String(m.releaseName ?? log.context?.releaseName ?? "a release"))],
    notes: m.rejectionReason ? [{ label: "Reason", value: String(m.rejectionReason) }] : [],
  }),
  "signoff.cancelled": (log, m) => ({
    tone: "remove",
    sentence: ["cancelled the pending sign-off for ", s(log.context?.releaseName ?? "a release")],
    notes: m.reason ? [{ label: "Why", value: String(m.reason) }] : [],
  }),

  // ── Reminders ────────────────────────────────────────
  "reminder.sent": (_log, m) => ({
    tone: "system",
    sentence: ["reminded ", s(String(m.recipient_email ?? "a tester")), " about ", s(plural(m.pending_count, "unfinished test")), " due ", humanize(m.due_at)],
  }),
  "reminder.urgent_escalation_sent": (_log, m) => ({
    tone: "alert",
    sentence: ["sent a final-day warning to ", s(String(m.recipient_email ?? "a tester")), " about ", s(plural(m.untouched_count, "untouched test"))],
  }),
  "reminder.failed_repeatedly": (_log, m) => ({
    tone: "alert",
    sentence: ["couldn't deliver a reminder to ", s(String(m.assignee_email ?? "a tester")), ` after ${m.failure_count ?? "several"} tries`],
    notes: m.last_error ? [{ label: "Last error", value: String(m.last_error) }] : [],
  }),

  // ── Users ────────────────────────────────────────────
  "user.registered": (_log, m) => ({
    tone: "add",
    sentence: ["joined as ", s(roleLabel(String(m.role ?? "")) || "a user")],
    notes: m.email ? [{ label: "Email", value: String(m.email) }] : [],
  }),
  "user.role_changed": (log, m) => ({
    tone: "change",
    sentence: ["changed the role of ", s(String(thing(log, ["targetUserEmail"])))],
    changes: [{ label: "Role", from: roleLabel(m.oldRole as string), to: roleLabel(m.newRole as string) }],
  }),
  "user.role_updated": (log, m) => ({
    tone: "change",
    sentence: ["changed the role of ", s(thing(log))],
    changes: [{ label: "Role", from: roleLabel(m.oldRole as string), to: roleLabel(m.newRole as string) }],
  }),
  "user.profile_updated": (log, m) => ({
    tone: "change",
    sentence: m.isSelfUpdate ? ["updated their profile"] : ["updated the profile of ", s(thing(log, ["targetUserEmail"]))],
    notes: fieldList(m.updatedFields) ? [{ label: "Changed", value: fieldList(m.updatedFields) }] : [],
  }),
  "user.deleted": (log, m) => ({
    tone: "remove",
    sentence: ["removed the user ", s(String(m.deletedUserEmail ?? thing(log)))],
    notes: m.deletedUserRole ? [{ label: "Role", value: roleLabel(m.deletedUserRole as string) }] : [],
  }),
};

export function formatAudit(log: AuditLogEntry): FormattedAudit {
  const m = (log.metadata || {}) as Record<string, unknown>;
  const f = FORMATTERS[log.action];
  if (f) {
    const out = f(log, m);
    return {
      tone: out.tone ?? "change",
      sentence: out.sentence,
      changes: (out.changes ?? []).filter((c) => c.from !== c.to),
      notes: (out.notes ?? []).filter((n) => n.value),
    };
  }
  // Unknown action: still say something readable.
  const [, verb = log.action] = log.action.split(".");
  return {
    tone: log.actorId ? "change" : "system",
    sentence: [humanize(verb).toLowerCase(), " ", s(thing(log))],
    changes: [],
    notes: [],
  };
}

/** Readable name for an action code, for the filter menu. */
export function actionLabel(action: string): string {
  const [entity, verb = ""] = action.split(".");
  const entityName: Record<string, string> = {
    brd: "BRD",
    checklist_item: "Test",
    checklist_group: "Group",
    signoff: "Sign-off",
  };
  return `${entityName[entity] ?? humanize(entity)}: ${humanize(verb).toLowerCase()}`;
}

/** Plain-text version of an entry, for CSV export. */
export function auditSentence(log: AuditLogEntry): string {
  const f = formatAudit(log);
  return `${actorName(log)} ${f.sentence.map((p) => (typeof p === "string" ? p : p.strong)).join("")}`;
}
