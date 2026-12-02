import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { useChatUnread } from "@/context/ChatUnreadContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { Bell, CheckCircle2, Loader2, MessagesSquare } from "lucide-react";
import { errorMessage } from "@/lib/errors";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

export function Notifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingId, setMarkingId] = useState<string | null>(null);
  const navigate = useNavigate();
  const { refresh: refreshUnread } = useChatUnread();

  useEffect(() => {
    let cancelled = false;
    api
      .getNotifications()
      .then((response) => {
        if (!cancelled && response.success) setNotifications(response.data.notifications);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, "Failed to load notifications"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleMarkAsRead = async (id: string) => {
    try {
      setMarkingId(id);
      await api.markNotificationRead(id);
      setNotifications(notifications.map(n => n.id === id ? { ...n, isRead: true } : n));
      refreshUnread();
    } catch (err) {
      console.error("Failed to mark as read", err);
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
      refreshUnread();
    } catch (err) {
      console.error("Failed to mark all as read", err);
    }
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <PageHeader
        title="Notifications"
        description="Stay updated on your issue resolutions and checklist assignments."
        action={
          unreadCount > 0 && (
            <Button variant="outline" onClick={handleMarkAllAsRead}>
              <CheckCircle2 className="h-4 w-4" />
              Mark all as read
            </Button>
          )
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      {loading ? (
        <div className="flex justify-center items-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Loading notifications" />
        </div>
      ) : notifications.length === 0 ? (
        <Card>
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            description="When your issues are resolved, you'll be notified here."
          />
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {notifications.map((notification) => (
              <li
                key={notification.id}
                className={cn(
                  "flex items-start gap-3 px-4 py-4 transition-colors",
                  !notification.isRead && "bg-accent/40"
                )}
              >
                <span className="mt-1.5 flex size-2 shrink-0 items-center justify-center" aria-hidden>
                  {!notification.isRead && <span className="size-2 rounded-full bg-primary" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={cn("text-sm text-foreground", !notification.isRead ? "font-semibold" : "font-medium")}>
                        {!notification.isRead && <span className="sr-only">Unread: </span>}
                        {notification.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(notification.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {!notification.isRead && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleMarkAsRead(notification.id)}
                        disabled={markingId === notification.id}
                      >
                        {markingId === notification.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-label="Marking as read" />
                        ) : (
                          "Mark as read"
                        )}
                      </Button>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-foreground/80">{notification.message}</p>
                  {notification.type === "chat_message" && notification.relatedEntityId && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => navigate(`/projects/${notification.relatedEntityId}?tab=chat`)}
                    >
                      <MessagesSquare className="h-3.5 w-3.5" />
                      Open chat
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
