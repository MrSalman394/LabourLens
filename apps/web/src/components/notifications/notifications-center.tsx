"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Settings,
  Trash2,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileDropdown } from "@/components/profile-dropdown";
import { ApiClient } from "@/lib/api";
import { acquireRealtimeSocket, releaseRealtimeSocket } from "@/lib/realtime";
import {
  formatRelativeTime,
  getCategoryIcon,
  NotificationBell,
  NotificationItem,
} from "./notification-bell";
import { MessagesNavLink } from "../messaging/messages-nav-link";

const CATEGORY_TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "applications", label: "Applications" },
  { key: "hiring", label: "Hiring" },
  { key: "messages", label: "Messages" },
  { key: "updates", label: "Job Updates" },
  { key: "security", label: "Security & Account" },
  { key: "complaints", label: "Verification & Reports" },
] as const;

export function NotificationsCenterView({
  dashboardHref,
  messagesHref,
  portalLabel,
}: {
  dashboardHref?: string;
  messagesHref?: string;
  portalLabel?: string;
}) {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const resolveDashboardHref = () => {
    if (dashboardHref) return dashboardHref;
    const roles: string[] = user?.roles || [];
    if (roles.includes("ADMIN")) return "/admin/dashboard";
    if (roles.includes("MODERATOR")) return "/moderator/dashboard";
    if (roles.includes("EMPLOYER")) return "/employer/dashboard";
    return "/worker/dashboard";
  };

  const resolveMessagesHref = () => {
    if (messagesHref) return messagesHref;
    const roles: string[] = user?.roles || [];
    if (roles.includes("EMPLOYER")) return "/employer/messages";
    if (roles.includes("WORKER")) return "/worker/messages";
    return null;
  };

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: { page: number; limit: number; unreadOnly?: boolean; category?: string } = {
        page,
        limit: 15,
      };
      if (activeFilter === "unread") {
        params.unreadOnly = true;
      } else if (activeFilter !== "all") {
        params.category = activeFilter;
      }
      const res = await ApiClient.getNotifications(params);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
      setUnreadCount(res.unreadCount || 0);
    } catch (cause: any) {
      setError(cause?.message || "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [activeFilter, page]);

  useEffect(() => {
    ApiClient.getMe()
      .then((me) => {
        if (!me) {
          router.replace("/login?redirect=%2Fnotifications");
          return;
        }
        setUser(me);
      })
      .catch(() => {
        router.replace("/login?redirect=%2Fnotifications");
      });
  }, [router]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const socket = acquireRealtimeSocket();
    const onNew = (payload: { notification: NotificationItem; unreadCount: number }) => {
      setUnreadCount(payload.unreadCount);
      if (
        page === 1 &&
        (activeFilter === "all" ||
          activeFilter === "unread" ||
          activeFilter === payload.notification.category)
      ) {
        setItems((prev) => [payload.notification, ...prev.filter((n) => n.id !== payload.notification.id)].slice(0, 15));
        setTotal((prev) => prev + 1);
      }
    };
    const onUnread = (payload: { unreadCount: number }) => {
      setUnreadCount(payload.unreadCount);
    };
    socket?.on("notification:new", onNew);
    socket?.on("notification:unread_count", onUnread);
    return () => {
      socket?.off("notification:new", onNew);
      socket?.off("notification:unread_count", onUnread);
      releaseRealtimeSocket();
    };
  }, [activeFilter, page]);

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    try {
      const res = await ApiClient.markNotificationRead(id);
      setUnreadCount(res.unreadCount);
      setItems((prev) => {
        if (activeFilter === "unread") {
          return prev.filter((item) => item.id !== id);
        }
        return prev.map((item) => (item.id === id ? { ...item, isRead: true } : item));
      });
    } catch (cause: any) {
      setError(cause?.message || "Could not mark notification as read.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await ApiClient.markAllNotificationsRead();
      setUnreadCount(0);
      setItems((prev) => (activeFilter === "unread" ? [] : prev.map((item) => ({ ...item, isRead: true }))));
    } catch (cause: any) {
      setError(cause?.message || "Could not mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await ApiClient.deleteNotification(id);
      setUnreadCount(res.unreadCount);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
    } catch (cause: any) {
      setError(cause?.message || "Could not delete notification.");
    } finally {
      setBusyId(null);
    }
  };

  const resolvedMessagesHref = resolveMessagesHref();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href={resolveDashboardHref()} aria-label="Dashboard">
              <BrandMark />
            </Link>
            {portalLabel && (
              <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200 sm:inline-flex">
                {portalLabel}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            {resolvedMessagesHref && <MessagesNavLink href={resolvedMessagesHref} />}
            <NotificationBell />
            <ThemeToggle />
            <ProfileDropdown initialUser={user} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href={resolveDashboardHref()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to dashboard
            </Link>
            <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Bell className="h-6 w-6 text-primary" />
              Notifications
              {unreadCount > 0 && (
                <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">
                  {unreadCount} unread
                </span>
              )}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Stay updated on job applications, interviews, hiring offers, messages, and account security alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={markingAll || unreadCount === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              {markingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />}
              Mark all as read
            </button>
            <Link
              href="/profile?tab=notifications"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
            >
              <Settings className="h-3.5 w-3.5" />
              Preferences
            </Link>
          </div>
        </div>

        {/* Category Filters */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORY_TABS.map((tab) => {
            const active = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveFilter(tab.key);
                  setPage(1);
                }}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* Notification List */}
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <Bell className="mx-auto h-10 w-10 text-muted-foreground/40" />
              <p className="mt-3 text-sm font-semibold text-foreground">No notifications here</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeFilter === "unread"
                  ? "You have read every notification."
                  : "Activity related to your jobs, applications, and account will appear here."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`flex flex-col gap-3 p-4 transition sm:flex-row sm:items-start sm:justify-between sm:p-5 ${
                    !item.isRead ? "bg-primary/5" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-border bg-background">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && (
                          <span className="h-2 w-2 rounded-full bg-primary" aria-label="Unread" />
                        )}
                        <h2 className={`text-sm ${!item.isRead ? "font-bold text-foreground" : "font-semibold text-foreground"}`}>
                          {item.title}
                        </h2>
                        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {item.type.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                        {item.body}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                        <span>{formatRelativeTime(item.createdAt)}</span>
                        {item.payload?.actionUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!item.isRead) void handleMarkRead(item.id);
                              router.push(String(item.payload?.actionUrl));
                            }}
                            className="font-semibold text-primary hover:underline"
                          >
                            Open details →
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                    {!item.isRead && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleMarkRead(item.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:bg-muted disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleDelete(item.id)}
                      aria-label="Delete notification"
                      className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {total > 0 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages} · {total} notifications
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
