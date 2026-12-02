import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/utils/api";
import { useAuth } from "@/context/AuthContext";

const POLL_MS = 30_000;

interface ChatUnreadValue {
  /** Unread chat messages per project id (projects with none are absent). */
  unreadByProject: Record<string, number>;
  totalChatUnread: number;
  notificationsUnread: number;
  /** Re-fetch both counts now. */
  refresh: () => void;
  /** Zero a project's chat count locally (after marking it read). */
  clearProject: (projectId: string) => void;
}

const noop = () => {};
const EMPTY: ChatUnreadValue = {
  unreadByProject: {},
  totalChatUnread: 0,
  notificationsUnread: 0,
  refresh: noop,
  clearProject: noop,
};

const ChatUnreadContext = createContext<ChatUnreadValue>(EMPTY);

/**
 * Unread badges for the app shell: chat messages per project and the
 * notification count. Polls every 30s while the browser tab is visible.
 */
export function ChatUnreadProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().profile?.id;
  const [unreadByProject, setUnreadByProject] = useState<Record<string, number>>({});
  const [notificationsUnread, setNotificationsUnread] = useState(0);
  const inFlight = useRef(false);

  const refresh = useCallback(() => {
    if (!userId || inFlight.current) return;
    inFlight.current = true;
    Promise.allSettled([api.getChatUnread(), api.getNotifications({ limit: 1 })])
      .then(([chat, notes]) => {
        if (chat.status === "fulfilled") {
          const rows: { projectId: string; unread: number }[] = chat.value.data || [];
          setUnreadByProject(Object.fromEntries(rows.map((r) => [r.projectId, r.unread])));
        }
        if (notes.status === "fulfilled") setNotificationsUnread(notes.value.data?.unreadCount ?? 0);
      })
      .finally(() => {
        inFlight.current = false;
      });
  }, [userId]);

  useEffect(() => {
    refresh();
    const id = window.setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const clearProject = useCallback((projectId: string) => {
    setUnreadByProject((cur) => {
      if (!cur[projectId]) return cur;
      const next = { ...cur };
      delete next[projectId];
      return next;
    });
  }, []);

  const value = useMemo<ChatUnreadValue>(
    () => ({
      unreadByProject,
      totalChatUnread: Object.values(unreadByProject).reduce((n, c) => n + c, 0),
      notificationsUnread,
      refresh,
      clearProject,
    }),
    [unreadByProject, notificationsUnread, refresh, clearProject]
  );

  return <ChatUnreadContext.Provider value={value}>{children}</ChatUnreadContext.Provider>;
}

/** Outside the provider (e.g. isolated component tests) this is a no-op. */
// eslint-disable-next-line react-refresh/only-export-components
export const useChatUnread = () => useContext(ChatUnreadContext);

/** "99+" style label for a count badge. */
// eslint-disable-next-line react-refresh/only-export-components
export const badgeLabel = (n: number) => (n > 99 ? "99+" : String(n));
