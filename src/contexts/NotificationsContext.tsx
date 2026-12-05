import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "./AuthContext";

export interface AppNotification {
  id: string;
  recipient_id: string | null;
  title: string;
  body: string;
  type: string;
  status: string;
  created_at: string;
  read_at: string | null;
}

interface NotificationsContextType {
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextType | null>(null);

export function NotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const unreadCount = notifications.filter(
    (n) => n.status !== "READ" && !n.read_at,
  ).length;

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, recipient_id, title, body, type, status, created_at, read_at")
        .or(`recipient_id.eq.${user.id},recipient_id.is.null`)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error || !data) return;

      const stored = localStorage.getItem(`read_notifs_${user.id}`);
      const readSet = new Set<string>(stored ? JSON.parse(stored) : []);

      const processed = (data as AppNotification[]).map((n) => {
        const isLocallyRead = readSet.has(n.id);
        const isUserRead =
          n.recipient_id === user.id && (n.status === "READ" || Boolean(n.read_at));
        if (isLocallyRead || isUserRead) {
          return {
            ...n,
            status: "READ",
            read_at: n.read_at || new Date().toISOString(),
          };
        }
        if (!n.recipient_id) {
          return { ...n, status: "UNREAD", read_at: null };
        }
        return n;
      });

      setNotifications(processed);
    } catch {
      // ignore fetch error
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }

    fetchNotifications();

    // Scoped server-side filter prevents 50k+ broadcast fanout across every socket
    const channel = supabase
      .channel(`user_notifs_${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${user.id}`,
        },
        (payload) => {
          const notif = payload.new as AppNotification;
          setNotifications((prev) => {
            if (prev.some((p) => p.id === notif.id)) return prev;
            return [notif, ...prev].slice(0, 50);
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchNotifications]);

  const markAsRead = async (id: string) => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, status: "READ", read_at: nowIso } : n,
      ),
    );

    try {
      const stored = localStorage.getItem(`read_notifs_${user.id}`);
      const readSet = new Set<string>(stored ? JSON.parse(stored) : []);
      readSet.add(id);
      localStorage.setItem(
        `read_notifs_${user.id}`,
        JSON.stringify(Array.from(readSet)),
      );
    } catch {
      // ignore
    }

    const target = notifications.find((n) => n.id === id);
    if (target?.recipient_id === user.id) {
      await supabase
        .from("notifications")
        .update({ status: "READ", read_at: nowIso })
        .eq("id", id);
    }
  };

  const markAllAsRead = async () => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, status: "READ", read_at: n.read_at || nowIso })),
    );

    try {
      const stored = localStorage.getItem(`read_notifs_${user.id}`);
      const readSet = new Set<string>(stored ? JSON.parse(stored) : []);
      notifications.forEach((n) => readSet.add(n.id));
      localStorage.setItem(
        `read_notifs_${user.id}`,
        JSON.stringify(Array.from(readSet)),
      );
    } catch {
      // ignore
    }

    await supabase
      .from("notifications")
      .update({ status: "READ", read_at: nowIso })
      .eq("recipient_id", user.id)
      .neq("status", "READ");
  };

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsContextType {
  const ctx = useContext(NotificationsContext);
  if (!ctx) {
    return {
      notifications: [],
      unreadCount: 0,
      markAsRead: async () => {},
      markAllAsRead: async () => {},
      refreshNotifications: async () => {},
    };
  }
  return ctx;
}
