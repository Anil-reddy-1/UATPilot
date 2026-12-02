import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Loader2, MessagesSquare, SendHorizontal, Trash2 } from "lucide-react";
import { api } from "@/utils/api";
import { useAuth } from "@/context/AuthContext";
import { useChatUnread } from "@/context/ChatUnreadContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Notice } from "@/components/ui/notice";
import { LoadingState } from "@/components/ui/loading-state";
import { cn, initialsOf } from "@/lib/utils";
import { dayLabel, mergeMessages, startsGroup } from "@/lib/chat";
import type { ChatMessage, ChatPage, Role } from "@/types/project";

const POLL_MS = 4000;
const MAX_LENGTH = 4000;
const NEAR_BOTTOM_PX = 80;
// While the chat is open and visible, re-mark it read this often so the server
// knows someone is reading and skips notifying them.
const READ_HEARTBEAT_MS = 20_000;

const roleName: Record<Role, string> = {
  admin: "Admin",
  pm_ba: "PM",
  business_owner: "Business owner",
  business_user: "Tester",
};

// Same role colours as the sidebar avatars.
const roleAvatar: Record<Role, string> = {
  business_user: "bg-emerald-600 text-white",
  pm_ba: "bg-blue-600 text-white",
  business_owner: "bg-violet-600 text-white",
  admin: "bg-slate-700 text-white",
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

const nameOf = (m: ChatMessage) => (m.author ? m.author.displayName || m.author.email : "Former user");

const initials = (m: ChatMessage) => initialsOf(nameOf(m));

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback;

/**
 * Project chat: one thread shared by the PM, testers, business owners and
 * admins on this project. Polls for new messages while the tab is open and
 * the browser tab is visible.
 */
export function ProjectChatPanel({ projectId, pmId, canManage }: { projectId: string; pmId: string; canManage: boolean }) {
  const { profile } = useAuth();
  const { clearProject, refresh: refreshUnread } = useChatUnread();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(0);
  const myId = profile?.id;

  const cursor = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const preserveFrom = useRef<number | null>(null);
  const lastCount = useRef(0);
  const lastMarkedRead = useRef(0);

  const markRead = useCallback(
    (refreshCounts: boolean) => {
      lastMarkedRead.current = Date.now();
      api
        .markProjectChatRead(projectId)
        .then(() => {
          clearProject(projectId);
          // Reading also clears this project's chat notification.
          if (refreshCounts) refreshUnread();
        })
        .catch(() => {
          // Not critical: the next heartbeat retries.
        });
    },
    [projectId, clearProject, refreshUnread]
  );

  const isNearBottom = () => {
    const el = listRef.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    stickToBottom.current = true;
    setUnseen(0);
  };

  const applyLatest = useCallback((page: ChatPage) => {
    cursor.current = page.serverTime;
    stickToBottom.current = true;
    setMessages(page.messages);
    setHasMore(Boolean(page.hasMore));
  }, []);

  const loadLatest = useCallback(
    async () => applyLatest((await api.getProjectMessages(projectId)).data),
    [projectId, applyLatest]
  );

  useEffect(() => {
    // Mounted once per project (keyed by project id), so no reset is needed here.
    let cancelled = false;
    api
      .getProjectMessages(projectId)
      .then((res) => {
        if (cancelled) return;
        applyLatest(res.data);
        markRead(true);
      })
      .catch((err) => !cancelled && setError(errorText(err, "Couldn't load the chat.")))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [projectId, applyLatest, markRead]);

  // Poll for new and deleted messages while the browser tab is visible.
  useEffect(() => {
    if (loading) return;
    let stopped = false;
    let inFlight = false;
    const poll = async () => {
      if (stopped || inFlight || !cursor.current || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        const res = await api.getProjectMessages(projectId, { after: cursor.current });
        const page: ChatPage = res.data;
        if (stopped) return;
        if (page.reset) {
          await loadLatest();
          markRead(true);
        } else {
          cursor.current = page.serverTime;
          stickToBottom.current = isNearBottom();
          setMessages((cur) => mergeMessages(cur, page.messages));
          const fromOthers = page.messages.some((m) => !m.deleted && m.author?.id !== myId);
          if (fromOthers || Date.now() - lastMarkedRead.current > READ_HEARTBEAT_MS) markRead(fromOthers);
        }
      } catch {
        // Transient failures are retried on the next tick.
      } finally {
        inFlight = false;
      }
    };
    const id = window.setInterval(poll, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [projectId, loading, loadLatest, markRead, myId]);

  // Keep the view pinned: to the bottom for new messages (if the reader was
  // already there), or in place when older history is prepended.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (preserveFrom.current !== null) {
      el.scrollTop = el.scrollHeight - preserveFrom.current;
      preserveFrom.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
      setUnseen(0);
    } else if (messages.length > lastCount.current) {
      setUnseen((n) => n + (messages.length - lastCount.current));
    }
    lastCount.current = messages.length;
  }, [messages]);

  const loadOlder = async () => {
    if (!messages.length) return;
    setLoadingOlder(true);
    try {
      const res = await api.getProjectMessages(projectId, { before: messages[0].id });
      const page: ChatPage = res.data;
      const el = listRef.current;
      preserveFrom.current = el ? el.scrollHeight - el.scrollTop : null;
      stickToBottom.current = false;
      setMessages((cur) => mergeMessages(cur, page.messages));
      setHasMore(Boolean(page.hasMore));
    } catch (err) {
      setError(errorText(err, "Couldn't load earlier messages."));
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.postProjectMessage(projectId, body);
      setDraft("");
      stickToBottom.current = true;
      setMessages((cur) => mergeMessages(cur, [res.data]));
    } catch (err) {
      setError(errorText(err, "Couldn't send your message."));
    } finally {
      setSending(false);
    }
  };

  const remove = async (m: ChatMessage) => {
    setConfirmingId(null);
    try {
      const res = await api.deleteProjectMessage(projectId, m.id);
      setMessages((cur) => mergeMessages(cur, [res.data]));
    } catch (err) {
      setError(errorText(err, "Couldn't delete the message."));
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  if (loading) return <LoadingState message="Loading chat…" />;

  const tooLong = draft.length > MAX_LENGTH;

  return (
    <div className="flex h-[min(640px,calc(100vh-16rem))] min-h-[420px] flex-col rounded-xl border bg-card shadow-xs">
      {error && (
        <div className="p-3 border-b">
          <Notice tone="error" onDismiss={() => setError(null)}>{error}</Notice>
        </div>
      )}

      <div className="relative flex-1 min-h-0">
        <div
          ref={listRef}
          className="h-full overflow-y-auto px-4 py-4"
          onScroll={() => {
            stickToBottom.current = isNearBottom();
            if (stickToBottom.current) setUnseen(0);
          }}
          role="log"
          aria-live="polite"
          aria-label="Project chat messages"
        >
          {hasMore && (
            <div className="flex justify-center pb-3">
              <Button size="sm" variant="ghost" onClick={loadOlder} disabled={loadingOlder}>
                {loadingOlder && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />} Load earlier messages
              </Button>
            </div>
          )}

          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground gap-2">
              <span className="mb-2 flex size-12 items-center justify-center rounded-xl bg-accent text-primary">
                <MessagesSquare className="size-6" strokeWidth={1.75} aria-hidden />
              </span>
              <p className="text-base font-semibold text-foreground">No messages yet</p>
              <p className="text-sm max-w-sm">Everyone on this project can see this chat: the project manager, testers, business owners and admins.</p>
            </div>
          ) : (
            <ol className="space-y-1">
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
                const header = startsGroup(prev, m);
                const mine = Boolean(profile && m.author?.id === profile.id);
                const canDelete = mine || canManage;
                const role = m.author ? (m.author.id === pmId ? "PM" : roleName[m.author.role]) : null;
                return (
                  <li key={m.id}>
                    {newDay && (
                      <div className="flex items-center gap-3 py-3 text-xs text-muted-foreground" role="separator">
                        <span className="h-px flex-1 bg-border" />
                        {dayLabel(m.createdAt)}
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    )}
                    <div className={cn("group flex gap-3", header ? "pt-3" : undefined)}>
                      <div className="w-8 shrink-0">
                        {header && (
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className={cn("text-xs font-medium", m.author && roleAvatar[m.author.role])}>{initials(m)}</AvatarFallback>
                          </Avatar>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        {header && (
                          <div className="mb-1 flex flex-wrap items-baseline gap-2">
                            <span className="text-sm font-medium text-foreground">{mine ? "You" : nameOf(m)}</span>
                            {role && <span className="text-xs text-muted-foreground">{role}</span>}
                            <time className="text-xs text-muted-foreground" dateTime={m.createdAt}>{timeOf(m.createdAt)}</time>
                          </div>
                        )}
                        <p
                          className={cn(
                            "inline-block max-w-full whitespace-pre-wrap break-words rounded-lg px-3 py-1.5 text-sm text-foreground",
                            mine ? "bg-accent" : "bg-muted/70"
                          )}
                        >
                          {m.body}
                        </p>
                      </div>
                      {canDelete && (
                        <div className="flex shrink-0 items-start gap-1 self-end opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100 data-[open=true]:opacity-100" data-open={confirmingId === m.id}>
                          {confirmingId === m.id ? (
                            <>
                              <Button size="xs" variant="destructive" onClick={() => remove(m)}>Delete</Button>
                              <Button size="xs" variant="ghost" onClick={() => setConfirmingId(null)}>Keep</Button>
                            </>
                          ) : (
                            <Button size="icon-xs" variant="ghost" onClick={() => setConfirmingId(m.id)} aria-label={`Delete message from ${mine ? "you" : nameOf(m)} at ${timeOf(m.createdAt)}`}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {unseen > 0 && (
          <Button size="sm" className="tabular absolute bottom-3 left-1/2 -translate-x-1/2 shadow-sm" onClick={scrollToBottom}>
            <ArrowDown className="h-3.5 w-3.5 mr-1.5" aria-hidden /> {unseen} new {unseen === 1 ? "message" : "messages"}
          </Button>
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="flex-1 space-y-1">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Message the project team"
            aria-label="Message"
            aria-invalid={tooLong || undefined}
            rows={1}
            className="min-h-10 max-h-40 resize-none"
          />
          {tooLong && <p className="text-xs text-destructive">{draft.length - MAX_LENGTH} characters over the {MAX_LENGTH} limit.</p>}
        </div>
        <Button type="submit" disabled={!draft.trim() || sending || tooLong} aria-label="Send message">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
        </Button>
      </form>
      <p className="-mt-1 px-3 pb-2.5 text-xs text-muted-foreground">Enter to send, Shift+Enter for a new line.</p>
    </div>
  );
}
