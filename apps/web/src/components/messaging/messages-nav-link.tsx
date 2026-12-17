"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { ApiClient } from "@/lib/api";
import { acquireRealtimeSocket, releaseRealtimeSocket } from "@/lib/realtime";

export function MessagesNavLink({
  href,
  label = "Messages",
}: {
  href: string;
  label?: string;
}) {
  const [unreadMessages, setUnreadMessages] = useState(0);

  const loadUnread = useCallback(async () => {
    try {
      const res = await ApiClient.getUnreadMessageCount();
      setUnreadMessages(res.unreadMessages || 0);
    } catch {
      // Silent fail
    }
  }, []);

  useEffect(() => {
    void loadUnread();
    const socket = acquireRealtimeSocket();

    const onUnread = (payload: { unreadMessages: number }) => {
      setUnreadMessages(payload.unreadMessages ?? 0);
    };

    const onNewMessage = (payload: { message?: { isMine?: boolean } }) => {
      if (payload?.message && !payload.message.isMine) {
        void loadUnread();
      }
    };

    socket?.on("message:unread_count", onUnread);
    socket?.on("message:new", onNewMessage);

    const interval = window.setInterval(() => {
      void loadUnread();
    }, 30000);

    return () => {
      socket?.off("message:unread_count", onUnread);
      socket?.off("message:new", onNewMessage);
      releaseRealtimeSocket();
      window.clearInterval(interval);
    };
  }, [loadUnread]);

  return (
    <Link
      href={href}
      className="relative inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-muted"
    >
      <MessageSquare className="h-3.5 w-3.5 text-primary" />
      <span>{label}</span>
      {unreadMessages > 0 && (
        <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
          {unreadMessages > 99 ? "99+" : unreadMessages}
        </span>
      )}
    </Link>
  );
}
