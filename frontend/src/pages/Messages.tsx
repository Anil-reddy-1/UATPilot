import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Loader2, Mail, Search, Send, X } from "lucide-react";
import { api } from "@/utils/api";
import { errorMessage } from "@/lib/errors";
import { cn, initialsOf } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Notice } from "@/components/ui/notice";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ProjectChip } from "@/components/ui/project-chip";

interface Recipient {
  id: string;
  email: string;
  displayName: string;
  role: string;
  sharedProjects: { id: string; name: string }[];
}

interface SentMessage {
  id: string;
  subject: string;
  body: string;
  deliveryStatus: "pending" | "sent" | "failed";
  error: string | null;
  createdAt: string;
  recipient: { id: string | null; email: string; displayName: string; role: string | null };
}

const MAX_RECIPIENTS = 25;
const MAX_SUBJECT = 150;
const MAX_BODY = 5000;

const ROLE_ORDER = ["pm_ba", "business_owner", "business_user", "admin"];
const ROLE_LABEL: Record<string, string> = {
  pm_ba: "PM / BA",
  business_owner: "Business owners",
  business_user: "Business users",
  admin: "Admins",
};
const ROLE_AVATAR: Record<string, string> = {
  business_user: "bg-emerald-600 text-white",
  pm_ba: "bg-blue-600 text-white",
  business_owner: "bg-violet-600 text-white",
  admin: "bg-slate-700 text-white",
};

function Avatar({ name, role, className }: { name: string; role: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        (role && ROLE_AVATAR[role]) || "bg-slate-400 text-white",
        className
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function Messages() {
  const [searchParams] = useSearchParams();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [sent, setSent] = useState<SentMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.getMessageRecipients(), api.getSentMessages()]);
      setRecipients(r.data || []);
      setSent(s.data || []);
      setLoadError("");
      return (r.data || []) as Recipient[];
    } catch (err) {
      setLoadError(errorMessage(err, "Couldn't load your contacts. Check your connection and try again."));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // Load once; a ?to=<userId> link pre-selects that person.
  useEffect(() => {
    const to = searchParams.get("to");
    // Started a microtask after the effect, so no state is set synchronously inside it.
    void Promise.resolve()
      .then(load)
      .then((list) => {
        if (to && list.some((r) => r.id === to)) setSelected([to]);
      });
  }, [load, searchParams]);

  const byId = useMemo(() => new Map(recipients.map((r) => [r.id, r])), [recipients]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = recipients.filter(
      (r) =>
        !q ||
        r.displayName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.sharedProjects.some((p) => p.name.toLowerCase().includes(q))
    );
    return ROLE_ORDER.map((role) => ({ role, people: matches.filter((r) => r.role === role) })).filter((g) => g.people.length);
  }, [recipients, query]);

  const toggle = (id: string) =>
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MAX_RECIPIENTS ? cur : [...cur, id]));

  const canSend = selected.length > 0 && subject.trim() && body.trim() && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setNotice(null);
    try {
      const res = await api.sendMessage(selected, subject.trim(), body.trim());
      const { sent: ok, failed } = res.data as { sent: number; failed: number };
      if (failed === 0) {
        setNotice({ tone: "success", text: `Sent to ${ok} ${ok === 1 ? "person" : "people"}. Replies will go to your email.` });
        setSelected([]);
        setSubject("");
        setBody("");
      } else {
        setNotice({
          tone: ok ? "warning" : "error",
          text: ok
            ? `Sent to ${ok}, but ${failed} couldn't be delivered. See Sent for details.`
            : "The email couldn't be delivered. See Sent for the reason.",
        });
      }
      const s = await api.getSentMessages();
      setSent(s.data || []);
    } catch (err) {
      setNotice({ tone: "error", text: errorMessage(err, "Couldn't send the email.") });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <PageHeader
        title="Email"
        description="Email people on your projects. Each person gets their own copy, and replies go straight to your inbox."
      />

      {loadError && (
        <Notice tone="error" onDismiss={() => setLoadError("")}>
          {loadError}
        </Notice>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* Compose */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="size-4 text-primary" aria-hidden /> New email
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <form
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">
                  To{" "}
                  <span className="font-normal text-muted-foreground tabular">
                    {selected.length ? `(${selected.length} of ${MAX_RECIPIENTS})` : ""}
                  </span>
                </legend>

                {selected.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5" aria-label="Selected recipients">
                    {selected.map((id) => {
                      const r = byId.get(id);
                      if (!r) return null;
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            onClick={() => toggle(id)}
                            className="inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-0.5 pr-2 text-sm hover:bg-muted"
                            aria-label={`Remove ${r.displayName}`}
                          >
                            <Avatar name={r.displayName} role={r.role} className="size-6 text-[10px]" />
                            {r.displayName}
                            <X className="size-3.5 text-muted-foreground" aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name, email or project"
                    aria-label="Search people"
                    className="pl-9"
                  />
                </div>

                <div className="max-h-72 overflow-y-auto rounded-lg border">
                  {loading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" aria-hidden /> Loading people…
                    </div>
                  ) : groups.length === 0 ? (
                    <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {recipients.length === 0
                        ? "No one to email yet. Once you're on a project with others, they'll appear here."
                        : "No one matches that search."}
                    </p>
                  ) : (
                    groups.map((g) => (
                      <div key={g.role}>
                        <p className="sticky top-0 z-10 border-b bg-muted/80 px-3 py-1.5 text-xs font-medium text-muted-foreground">
                          {ROLE_LABEL[g.role] ?? g.role}
                        </p>
                        <ul>
                          {g.people.map((r) => {
                            const on = selected.includes(r.id);
                            return (
                              <li key={r.id}>
                                <label
                                  className={cn(
                                    "flex cursor-pointer items-center gap-3 border-b px-3 py-2 last:border-b-0 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring",
                                    on ? "bg-accent/60" : "hover:bg-muted/50"
                                  )}
                                >
                                  <input
                                    type="checkbox"
                                    className="sr-only"
                                    checked={on}
                                    onChange={() => toggle(r.id)}
                                    disabled={!on && selected.length >= MAX_RECIPIENTS}
                                  />
                                  <Avatar name={r.displayName} role={r.role} />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{r.displayName}</span>
                                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                                      <span className="truncate">{r.email}</span>
                                      {r.sharedProjects.slice(0, 2).map((p) => (
                                        <span key={p.id} className="hidden shrink-0 items-center gap-1 sm:inline-flex">
                                          <ProjectChip id={p.id} className="size-2" />
                                          {p.name}
                                        </span>
                                      ))}
                                    </span>
                                  </span>
                                  <span
                                    aria-hidden
                                    className={cn(
                                      "flex size-5 shrink-0 items-center justify-center rounded border",
                                      on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                                    )}
                                  >
                                    {on && <Check className="size-3.5" strokeWidth={3} />}
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))
                  )}
                </div>
              </fieldset>

              <div className="space-y-1.5">
                <label htmlFor="msg-subject" className="text-sm font-medium">
                  Subject
                </label>
                <Input
                  id="msg-subject"
                  value={subject}
                  maxLength={MAX_SUBJECT}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. Release 1.0 login test is blocked"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="msg-body" className="text-sm font-medium">
                    Message
                  </label>
                  <span className="text-xs text-muted-foreground tabular">
                    {body.length.toLocaleString()} / {MAX_BODY.toLocaleString()}
                  </span>
                </div>
                <Textarea
                  id="msg-body"
                  value={body}
                  maxLength={MAX_BODY}
                  onChange={(e) => setBody(e.target.value)}
                  rows={7}
                  placeholder="Write your message"
                />
              </div>

              {notice && (
                <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
                  {notice.text}
                </Notice>
              )}

              <div className="flex items-center justify-end gap-3">
                <p className="mr-auto text-xs text-muted-foreground">Sent from UATPilot. Replies go to your email address.</p>
                <Button type="submit" disabled={!canSend}>
                  {sending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
                  {sending ? "Sending…" : selected.length > 1 ? `Send to ${selected.length} people` : "Send email"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Sent */}
        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              Sent <span className="ml-1 font-normal text-muted-foreground tabular">{sent.length}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className={sent.length ? "px-0" : undefined}>
            {loading ? (
              <div className="flex justify-center py-10 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" aria-hidden />
                <span className="sr-only">Loading sent emails</span>
              </div>
            ) : sent.length === 0 ? (
              <EmptyState icon={Send} title="Nothing sent yet" description="Emails you send appear here with their delivery status." />
            ) : (
              <ul className="divide-y">
                {sent.map((m) => (
                  <li key={m.id} className="flex gap-3 px-(--card-spacing) py-3">
                    <Avatar name={m.recipient.displayName} role={m.recipient.role} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-medium">{m.recipient.displayName}</p>
                        <time dateTime={m.createdAt} className="shrink-0 text-xs text-muted-foreground tabular">
                          {when(m.createdAt)}
                        </time>
                      </div>
                      <p className="truncate text-sm">{m.subject}</p>
                      <p className="line-clamp-1 text-xs text-muted-foreground">{m.body}</p>
                      {m.deliveryStatus === "failed" ? (
                        <p className="mt-1.5 text-xs text-destructive" title={m.error ?? undefined}>
                          Not delivered{m.error ? `: ${m.error}` : ""}
                        </p>
                      ) : (
                        <StatusBadge
                          status={m.deliveryStatus === "sent" ? "Sent" : "Sending"}
                          variant={m.deliveryStatus === "sent" ? "success" : "neutral"}
                          className="mt-1.5 h-5 text-[11px]"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
