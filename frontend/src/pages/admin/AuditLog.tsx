import { useState, useEffect, useCallback, useMemo, Fragment } from "react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  type AuditLogEntry,
  type AuditTone,
  formatAudit,
  actorName,
  roleLabel,
  actionLabel,
  auditSentence,
} from "@/lib/auditFormat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Download,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Cog,
  ArrowRight,
  ScrollText,
  type LucideIcon,
} from "lucide-react";

const PAGE_SIZE = 50;

const TONES: Record<AuditTone, { icon: LucideIcon; className: string; label: string }> = {
  add: { icon: Plus, label: "Added", className: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800" },
  change: { icon: Pencil, label: "Changed", className: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:ring-blue-800" },
  remove: { icon: Trash2, label: "Removed", className: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:ring-rose-800" },
  approve: { icon: CheckCircle2, label: "Approved", className: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:ring-emerald-800" },
  alert: { icon: AlertTriangle, label: "Needs attention", className: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-800" },
  system: { icon: Cog, label: "Automatic", className: "bg-muted text-muted-foreground ring-border" },
};

const ENTITY_GROUPS: Record<string, string> = {
  project: "Projects",
  brd: "BRDs",
  checklist: "Checklists",
  checklist_item: "Tests",
  checklist_group: "Groups",
  issue: "Issues",
  signoff: "Sign-offs",
  reminder: "Reminders",
  user: "Users",
};

const RANGES: Record<string, { label: string; days: number | null }> = {
  any: { label: "Any time", days: null },
  "1": { label: "Today", days: 1 },
  "7": { label: "Last 7 days", days: 7 },
  "30": { label: "Last 30 days", days: 30 },
};

function dayKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayHeading(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (dayKey(iso) === dayKey(today.toISOString())) return "Today";
  if (dayKey(iso) === dayKey(yesterday.toISOString())) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: d.getFullYear() === today.getFullYear() ? undefined : "numeric",
  });
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Long test descriptions / issue bodies: first line, collapsed, cut at a word. */
function clip(text: string, max = 70) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 15)).replace(/[\s,.;:]+$/, "")}…`;
}

function csvCell(value: unknown) {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function AuditLog() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const [actionFilter, setActionFilter] = useState("all");
  const [brdFilter, setBrdFilter] = useState("all");
  const [whoFilter, setWhoFilter] = useState("all");
  const [range, setRange] = useState("any");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [openRaw, setOpenRaw] = useState<string | null>(null);
  const [actions, setActions] = useState<string[]>([]);
  const [brds, setBrds] = useState<Array<{ id: string; title: string; releaseName: string }>>([]);

  const filtersActive = !!q || actionFilter !== "all" || brdFilter !== "all" || whoFilter !== "all" || range !== "any";

  const params = useMemo(() => {
    const p: NonNullable<Parameters<typeof api.getAuditLogs>[0]> = {};
    if (q) p.q = q;
    if (actionFilter !== "all") p.action = actionFilter;
    if (brdFilter !== "all") p.brd_id = brdFilter;
    if (whoFilter === "system") p.actor_id = "null";
    const days = RANGES[range]?.days;
    if (days) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      start.setDate(start.getDate() - (days - 1));
      p.start_date = start.toISOString();
    }
    return p;
  }, [q, actionFilter, brdFilter, whoFilter, range]);

  // Any filter change goes back to page 1.
  useEffect(() => {
    void Promise.resolve().then(() => setPage(1));
  }, [params]);

  const fetchFilters = useCallback(async () => {
    try {
      const f = api.getAuditLogFilters();
      const [a, b] = await Promise.all([f.actions, f.brds]);
      setActions(a.data || []);
      setBrds(b.data || []);
    } catch (err) {
      console.error("Failed to load audit log filters:", err);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.getAuditLogs({ ...params, page, limit: PAGE_SIZE });
      setLogs(res.data || []);
      setTotalPages(res.meta?.pagination?.totalPages || 1);
      setTotal(res.meta?.pagination?.total ?? (res.data || []).length);
    } catch (err) {
      setError(errorMessage(err, "Couldn't load the audit log. Check your connection and try again."));
    } finally {
      setLoading(false);
    }
  }, [params, page]);

  useEffect(() => {
    void Promise.resolve().then(fetchFilters);
  }, [fetchFilters]);

  useEffect(() => {
    void Promise.resolve().then(fetchLogs);
  }, [fetchLogs]);

  const groupedActions = useMemo(() => {
    const groups: Record<string, string[]> = {};
    for (const a of actions) {
      const key = ENTITY_GROUPS[a.split(".")[0]] || "Other";
      (groups[key] ||= []).push(a);
    }
    return Object.entries(groups);
  }, [actions]);

  const clearFilters = () => {
    setSearch("");
    setActionFilter("all");
    setBrdFilter("all");
    setWhoFilter("all");
    setRange("any");
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all: AuditLogEntry[] = [];
      for (let p = 1; p <= 20; p++) {
        const res = await api.getAuditLogs({ ...params, page: p, limit: 100 });
        all.push(...(res.data || []));
        if (p >= (res.meta?.pagination?.totalPages || 1)) break;
      }
      const rows = [
        ["When", "Who", "Role", "What happened", "Project", "Release", "Changes", "Details", "Action code"],
        ...all.map((log) => {
          const f = formatAudit(log);
          return [
            new Date(log.createdAt).toLocaleString(),
            actorName(log),
            roleLabel(log.actor?.role),
            auditSentence(log),
            log.context?.projectName ?? "",
            log.context?.releaseName ?? "",
            f.changes.map((c) => `${c.label}: ${c.from ?? ""} -> ${c.to ?? ""}`).join("; "),
            f.notes.map((n) => `${n.label}: ${n.value}`).join("; "),
            log.action,
          ];
        }),
      ];
      const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err, "Couldn't export the audit log. Try again."));
    } finally {
      setExporting(false);
    }
  };

  const firstShown = (page - 1) * PAGE_SIZE + 1;
  const lastShown = firstShown + logs.length - 1;

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto">
      <PageHeader
        title="Audit log"
        description="Who changed what across projects, BRDs, tests, issues and sign-offs, newest first."
        action={
          <Button variant="outline" onClick={exportCsv} disabled={exporting || total === 0}>
            <Download className="h-4 w-4 mr-2" />
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      />

      {/* Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search the audit log"
            placeholder="Search people, tests, BRDs, projects, releases…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger aria-label="Kind of activity" className="w-full">
              <SelectValue placeholder="All activity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All activity</SelectItem>
              {groupedActions.map(([group, list]) => (
                <SelectGroup key={group}>
                  <SelectLabel>{group}</SelectLabel>
                  {list.map((a) => (
                    <SelectItem key={a} value={a}>
                      {actionLabel(a)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>

          <Select value={brdFilter} onValueChange={setBrdFilter}>
            <SelectTrigger aria-label="BRD" className="w-full">
              <SelectValue placeholder="All BRDs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All BRDs</SelectItem>
              {brds.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.title}
                  {b.releaseName ? ` (${b.releaseName})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={whoFilter} onValueChange={setWhoFilter}>
            <SelectTrigger aria-label="Who" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">People and automatic</SelectItem>
              <SelectItem value="system">Automatic only</SelectItem>
            </SelectContent>
          </Select>

          <Select value={range} onValueChange={setRange}>
            <SelectTrigger aria-label="Date range" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(RANGES).map(([k, r]) => (
                <SelectItem key={k} value={k}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between text-sm text-muted-foreground min-h-8">
          <span aria-live="polite">
            {loading ? "Loading…" : total === 0 ? "No events" : `${total.toLocaleString()} ${total === 1 ? "event" : "events"}`}
          </span>
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive flex items-center justify-between gap-4">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => void fetchLogs()}>
            Try again
          </Button>
        </div>
      )}

      {/* Feed */}
      {loading ? (
        <div className="space-y-5" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-4 w-14 mt-2" />
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : logs.length === 0 && !error ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <ScrollText className="h-10 w-10 text-muted-foreground/40 mb-3" strokeWidth={1.5} />
          <p className="font-medium">{filtersActive ? "Nothing matches these filters" : "Nothing has happened yet"}</p>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm">
            {filtersActive
              ? "Try a wider date range or a different search."
              : "Uploads, test results, issues and sign-offs will show up here as people work."}
          </p>
          {filtersActive && (
            <Button variant="outline" size="sm" className="mt-4" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <ol className="space-y-8">
          {logs.reduce<Array<{ key: string; heading: string; items: AuditLogEntry[] }>>((days, log) => {
            const key = dayKey(log.createdAt);
            const last = days[days.length - 1];
            if (last && last.key === key) last.items.push(log);
            else days.push({ key, heading: dayHeading(log.createdAt), items: [log] });
            return days;
          }, []).map((day) => (
            <li key={day.key}>
              <h2 className="text-sm font-semibold text-foreground pb-2 mb-1 border-b sticky top-0 bg-background z-10">
                {day.heading}
              </h2>
              <ol className="divide-y divide-border/60">
                {day.items.map((log) => (
                  <AuditRow
                    key={log.id}
                    log={log}
                    rawOpen={openRaw === log.id}
                    onToggleRaw={() => setOpenRaw((id) => (id === log.id ? null : log.id))}
                  />
                ))}
              </ol>
            </li>
          ))}
        </ol>
      )}

      {totalPages > 1 && !loading && (
        <nav className="flex items-center justify-between pt-4 border-t" aria-label="Audit log pages">
          <p className="text-sm text-muted-foreground">
            Showing {firstShown}–{lastShown} of {total.toLocaleString()}
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              Newer
            </Button>
            <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
              Older
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}

function AuditRow({ log, rawOpen, onToggleRaw }: { log: AuditLogEntry; rawOpen: boolean; onToggleRaw: () => void }) {
  const f = formatAudit(log);
  const tone = TONES[f.tone];
  const Icon = tone.icon;
  const ctx = log.context;
  // Project › release, minus whatever the sentence already names.
  const where = [ctx?.projectName, ctx?.releaseName]
    .filter((w): w is string => !!w && w !== ctx?.entityLabel);
  const role = roleLabel(log.actor?.role);

  return (
    <li className="flex gap-3 sm:gap-4 py-3">
      <time
        dateTime={log.createdAt}
        title={new Date(log.createdAt).toLocaleString()}
        className="w-14 sm:w-16 shrink-0 pt-1.5 text-xs text-muted-foreground tabular-nums text-right"
      >
        {timeOf(log.createdAt)}
      </time>
      <span
        className={cn("mt-0.5 h-7 w-7 shrink-0 rounded-full ring-1 inline-flex items-center justify-center", tone.className)}
        title={tone.label}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span className="sr-only">{tone.label}</span>
      </span>

      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[15px] leading-relaxed text-muted-foreground break-words">
          <span className="font-semibold text-foreground">{actorName(log)}</span>
          {role && <span className="ml-1.5 text-xs text-muted-foreground">({role})</span>}{" "}
          {f.sentence.map((part, i) =>
            typeof part === "string" ? (
              <Fragment key={i}>{part}</Fragment>
            ) : (
              <span key={i} className="font-medium text-foreground" title={clip(part.strong) !== part.strong ? part.strong : undefined}>
                {part.strong.length > 40 ? `“${clip(part.strong)}”` : part.strong}
              </span>
            )
          )}
        </p>

        <div className="flex items-baseline justify-between gap-4 text-xs text-muted-foreground">
          <p className="min-w-0 truncate">
            {where.map((w, i) => (
              <Fragment key={i}>
                {i > 0 && <span className="mx-1.5 text-muted-foreground/60">›</span>}
                {w}
              </Fragment>
            ))}
          </p>
          <button
            type="button"
            onClick={onToggleRaw}
            aria-expanded={rawOpen}
            className="shrink-0 hover:text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
          >
            {rawOpen ? "Hide raw data" : "Raw data"}
          </button>
        </div>

        {f.changes.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {f.changes.map((c, i) => (
              <li key={i} className="inline-flex items-center gap-1.5 flex-wrap">
                <span className="text-muted-foreground">{c.label}</span>
                <span className="text-muted-foreground line-through decoration-muted-foreground/40">{c.from}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground" aria-label="changed to" />
                <span className="font-medium text-foreground">{c.to}</span>
              </li>
            ))}
          </ul>
        )}

        {f.notes.length > 0 && (
          <dl className="text-sm space-y-0.5">
            {f.notes.map((n, i) => (
              <div key={i} className="flex gap-2">
                <dt className="text-muted-foreground shrink-0">{n.label}</dt>
                <dd className="min-w-0 break-words text-foreground">
                  {n.href && /^https?:\/\//.test(n.href) ? (
                    <a href={n.href} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
                      {n.value}
                    </a>
                  ) : (
                    n.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {rawOpen && (
          <pre className="mt-1 p-3 bg-muted rounded-md text-xs overflow-x-auto max-w-full">
            {JSON.stringify(
              { action: log.action, entity: `${log.entityType} ${log.entityId}`, actorId: log.actorId, metadata: log.metadata },
              null,
              2
            )}
          </pre>
        )}
      </div>
    </li>
  );
}
