"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Briefcase,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { ApiClient } from "@/lib/api";
import { acquireRealtimeSocket, releaseRealtimeSocket } from "@/lib/realtime";

export interface NotificationItem {
  id: string;
  type: string;
  category: string;
  title: string;
  body: string;
  payload?: {
    actionUrl?: string;
    [key: string]: unknown;
  } | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

export function getCategoryIcon(category: string) {
  switch (category) {
    case "applications":
      return <Briefcase className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case "hiring":
      return <UserCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
    case "messages":
      return <MessageSquare className="h-4 w-4 text-violet-600 dark:text-violet-400" />;
    case "security":
    case "complaints":
      return <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    default:
      return <Sparkles className="h-4 w-4 text-primary" />;
  }
}

export function NotificationBell({ notificationsHref = "/notifications" }: { notificationsHref?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadUnread = useCallback(async () => {
    try {
      const res = await ApiClient.getUnreadNotificationCount();
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Silent fail on transient error
    }
  }, []);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ApiClient.getNotifications({ page: 1, limit: 8 });
      setItems(res.items || []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      // Silent fail
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUnread();
    const socket = acquireRealtimeSocket();

    const onNew = (payload: { notification: NotificationItem; unreadCount: number }) => {
      setUnreadCount(payload.unreadCount);
      setItems((prev) => [payload.notification, ...prev.filter((n) => n.id !== payload.notification.id)].slice(0, 8));
    };

    const onUnread = (payload: { unreadCount: number }) => {
      setUnreadCount(payload.unreadCount);
    };

    socket?.on("notification:new", onNew);
    socket?.on("notification:unread_count", onUnread);

    const interval = window.setInterval(() => {
      void loadUnread();
    }, 30000);

    return () => {
      socket?.off("notification:new", onNew);
      socket?.off("notification:unread_count", onUnread);
      releaseRealtimeSocket();
      window.clearInterval(interval);
    };
  }, [loadUnread]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void loadPreview();
    }
  };

  const handleMarkRead = async (item: NotificationItem, navigate = false) => {
    if (!item.isRead) {
      try {
        const res = await ApiClient.markNotificationRead(item.id);
        setUnreadCount(res.unreadCount);
        setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, isRead: true } : entry)));
      } catch {
        // Ignore error
      }
    }
    if (navigate && item.payload?.actionUrl) {
      setOpen(false);
      router.push(item.payload.actionUrl);
    }
  };

  const handleMarkAll = async () => {
    try {
      await ApiClient.markAllNotificationsRead();
      setUnreadCount(0);
      setItems((prev) => prev.map((entry) => ({ ...entry, isRead: true })));
    } catch {
      // Ignore error
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={toggle}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 sm:w-96 origin-top-right rounded-2xl border border-border bg-card p-2 text-foreground shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
            <div>
              <h3 className="text-xs font-bold text-foreground">Notifications</h3>
              <p className="text-[11px] text-muted-foreground">
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-muted"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto py-1">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No notifications yet.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => void handleMarkRead(item, true)}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 transition hover:bg-muted/70 ${
                    !item.isRead ? "bg-primary/5" : ""
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-xs leading-snug ${!item.isRead ? "font-bold text-foreground" : "font-medium text-foreground"}`}>
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{item.body}</p>
                  </div>
                  {!item.isRead && (
                    <button
                      type="button"
                      title="Mark as read"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleMarkRead(item, false);
                      }}
                      className="mt-1 shrink-0 rounded-full p-1 text-primary hover:bg-primary/10"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px]">
            <Link
              href={notificationsHref}
              onClick={() => setOpen(false)}
              className="font-semibold text-primary hover:underline"
            >
              View all notifications
            </Link>
            <Link
              href="/profile?tab=notifications"
              onClick={() => setOpen(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              Preferences
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
