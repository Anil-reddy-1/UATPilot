import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/utils/api";
import { useChatUnread } from "@/context/ChatUnreadContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bell, CheckCircle2, Circle, Loader2, MessagesSquare } from "lucide-react";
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
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground mt-1">
            Stay updated on your issue resolutions and checklist assignments.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" onClick={handleMarkAllAsRead}>
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Mark all as read
          </Button>
        )}
      </div>

      {error && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="pt-4 pb-4 text-destructive">
            {error}
          </CardContent>
        </Card>
      )}

      {loading ? (
        <div className="flex justify-center items-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : notifications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Bell className="h-12 w-12 mb-4 opacity-20" />
            <p className="font-medium">No notifications yet</p>
            <p className="text-sm mt-1">When your issues are resolved, you'll be notified here.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {notifications.map((notification) => (
            <Card key={notification.id} className={`transition-colors ${!notification.isRead ? 'bg-primary/5 border-primary/20' : ''}`}>
              <CardHeader className="pb-3 flex flex-row items-start justify-between space-y-0">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    {!notification.isRead ? (
                      <Circle className="h-3 w-3 fill-primary text-primary" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
                    )}
                    {notification.title}
                  </CardTitle>
                  <CardDescription className="mt-1.5">
                    {new Date(notification.createdAt).toLocaleString()}
                  </CardDescription>
                </div>
                {!notification.isRead && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => handleMarkAsRead(notification.id)}
                    disabled={markingId === notification.id}
                  >
                    {markingId === notification.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Mark as read"
                    )}
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <p className="text-sm text-foreground/80">{notification.message}</p>
                {notification.type === "chat_message" && notification.relatedEntityId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => navigate(`/projects/${notification.relatedEntityId}?tab=chat`)}
                  >
                    <MessagesSquare className="mr-1.5 h-3.5 w-3.5" />
                    Open chat
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
