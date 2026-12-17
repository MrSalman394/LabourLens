"use client";

import React, { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCheck,
  ChevronLeft,
  Flag,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { getAvatarUrl, getUserInitials, ProfileDropdown } from "@/components/profile-dropdown";
import { ApiClient } from "@/lib/api";
import { acquireRealtimeSocket, getActiveRealtimeSocket, releaseRealtimeSocket } from "@/lib/realtime";
import { formatRelativeTime, NotificationBell } from "../notifications/notification-bell";

interface ParticipantSummary {
  id: string;
  displayName: string;
  profilePictureUrl: string | null;
  role: string;
  isVerified: boolean;
  lastReadAt: string | null;
}

interface ConversationSummary {
  id: string;
  jobPostingId: string | null;
  jobApplicationId: string | null;
  isClosed: boolean;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
  unreadCount: number;
  jobPosting: { id: string; title: string; status: string } | null;
  jobApplication: { id: string; status: string } | null;
  otherParticipant: ParticipantSummary | null;
  lastMessage: {
    id: string;
    senderUserId: string;
    body: string;
    isSystemMessage: boolean;
    sentAt: string;
  } | null;
}

interface MessageItem {
  id: string;
  conversationId: string;
  senderUserId: string;
  body: string;
  isSystemMessage: boolean;
  sentAt: string;
  isMine: boolean;
  isReadByOther: boolean;
}

interface EligibleContact {
  jobApplicationId: string;
  applicationStatus: string;
  jobPostingId: string;
  jobTitle: string;
  otherUser: {
    id: string;
    displayName: string;
    profilePictureUrl: string | null;
    role: string;
    isVerified?: boolean;
    headline?: string | null;
  };
}

export function MessagesWorkspace({
  roleScope,
}: {
  roleScope: "EMPLOYER" | "WORKER";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversationId");

  const dashboardHref = roleScope === "EMPLOYER" ? "/employer/dashboard" : "/worker/dashboard";
  const notificationsHref = roleScope === "EMPLOYER" ? "/employer/notifications" : "/worker/notifications";
  const portalLabel = roleScope === "EMPLOYER" ? "Employer Messages" : "Worker Messages";

  const [user, setUser] = useState<any>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messagePage, setMessagePage] = useState(1);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [typingOther, setTypingOther] = useState(false);
  const [error, setError] = useState("");

  // New Conversation modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [eligibleContacts, setEligibleContacts] = useState<EligibleContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);

  // Report modal
  const [reportTarget, setReportTarget] = useState<{ conversationId: string; messageId?: string } | null>(null);
  const [reportCategory, setReportCategory] = useState("HARASSMENT");
  const [reportSeverity, setReportSeverity] = useState("MEDIUM");
  const [reportDescription, setReportDescription] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState("");

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);

  const selectedConversation = conversations.find((c) => c.id === selectedId) || null;

  const loadConversations = useCallback(async (q?: string) => {
    try {
      const res = await ApiClient.getConversations({ page: 1, limit: 40, q });
      setConversations(res.items || []);
    } catch (cause: any) {
      setError(cause?.message || "Failed to load conversations.");
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId: string, pageNum = 1, appendOlder = false) => {
    setLoadingMessages(true);
    setError("");
    try {
      const res = await ApiClient.getConversationMessages(conversationId, { page: pageNum, limit: 30 });
      const fetched: MessageItem[] = res.items || [];
      setHasMoreMessages(Boolean(res.hasMore));
      setMessagePage(pageNum);
      setMessages((prev) => (appendOlder ? [...fetched, ...prev] : fetched));

      if (!appendOlder) {
        await ApiClient.markConversationRead(conversationId).catch(() => {});
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)),
        );
      }
    } catch (cause: any) {
      setError(cause?.message || "Unable to load messages for this conversation.");
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    ApiClient.getMe()
      .then((me) => {
        if (!me) {
          router.replace(`/login?redirect=${encodeURIComponent(`/${roleScope.toLowerCase()}/messages`)}`);
          return;
        }
        setUser(me);
      })
      .catch(() => {
        router.replace("/login");
      });
  }, [roleScope, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConversations(searchQuery);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadConversations, searchQuery]);

  useEffect(() => {
    if (!selectedId && conversations.length > 0 && typeof window !== "undefined" && window.innerWidth >= 1024) {
      setSelectedId(conversations[0].id);
    }
  }, [conversations, selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    setTypingOther(false);
    void loadMessages(selectedId, 1, false);
  }, [loadMessages, selectedId]);

  useEffect(() => {
    if (messagePage === 1) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, messagePage]);

  useEffect(() => {
    const socket = acquireRealtimeSocket();

    const onMessageNew = (payload: { conversationId: string; message: MessageItem }) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === payload.conversationId);
        if (!exists) {
          void loadConversations(searchQuery);
          return prev;
        }
        const updated = prev.map((c) => {
          if (c.id !== payload.conversationId) return c;
          const isActive = payload.conversationId === selectedId;
          return {
            ...c,
            lastMessageAt: payload.message.sentAt,
            lastMessage: {
              id: payload.message.id,
              senderUserId: payload.message.senderUserId,
              body: payload.message.body,
              isSystemMessage: payload.message.isSystemMessage,
              sentAt: payload.message.sentAt,
            },
            unreadCount: isActive || payload.message.isMine ? 0 : c.unreadCount + 1,
          };
        });
        return [...updated].sort(
          (a, b) =>
            new Date(b.lastMessageAt || b.updatedAt).getTime() -
            new Date(a.lastMessageAt || a.updatedAt).getTime(),
        );
      });

      if (payload.conversationId === selectedId) {
        setTypingOther(false);
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message.id)) return prev;
          return [...prev, payload.message];
        });
        if (!payload.message.isMine) {
          void ApiClient.markConversationRead(payload.conversationId).catch(() => {});
        }
      }
    };

    const onConversationCreated = (payload: { conversation: ConversationSummary }) => {
      setConversations((prev) => {
        if (prev.some((c) => c.id === payload.conversation.id)) return prev;
        return [payload.conversation, ...prev];
      });
    };

    const onConversationRead = (payload: { conversationId: string; readByUserId: string; readAt: string }) => {
      if (payload.conversationId === selectedId && payload.readByUserId !== user?.id) {
        const readTime = new Date(payload.readAt).getTime();
        setMessages((prev) =>
          prev.map((m) =>
            m.isMine && new Date(m.sentAt).getTime() <= readTime ? { ...m, isReadByOther: true } : m,
          ),
        );
      }
    };

    const onTyping = (payload: { conversationId: string; userId: string; isTyping: boolean }) => {
      if (payload.conversationId === selectedId && payload.userId !== user?.id) {
        setTypingOther(payload.isTyping);
      }
    };

    socket?.on("message:new", onMessageNew);
    socket?.on("conversation:created", onConversationCreated);
    socket?.on("conversation:read", onConversationRead);
    socket?.on("conversation:typing", onTyping);

    return () => {
      socket?.off("message:new", onMessageNew);
      socket?.off("conversation:created", onConversationCreated);
      socket?.off("conversation:read", onConversationRead);
      socket?.off("conversation:typing", onTyping);
      releaseRealtimeSocket();
    };
  }, [loadConversations, searchQuery, selectedId, user?.id]);

  const emitTyping = (isTyping: boolean) => {
    const socket = getActiveRealtimeSocket();
    if (!socket || !selectedId) return;
    socket.emit("conversation:typing", { conversationId: selectedId, isTyping });
  };

  const handleComposerChange = (value: string) => {
    setComposerText(value);
    emitTyping(value.trim().length > 0);
    if (typingTimerRef.current) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, 1800);
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!selectedId || sending) return;
    const trimmed = composerText.trim();
    if (!trimmed) return;

    setSending(true);
    setError("");
    emitTyping(false);
    try {
      const sent = await ApiClient.sendConversationMessage(selectedId, trimmed);
      setComposerText("");
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setConversations((prev) =>
        [...prev]
          .map((c) =>
            c.id === selectedId
              ? {
                  ...c,
                  lastMessageAt: sent.sentAt,
                  lastMessage: {
                    id: sent.id,
                    senderUserId: sent.senderUserId,
                    body: sent.body,
                    isSystemMessage: sent.isSystemMessage,
                    sentAt: sent.sentAt,
                  },
                }
              : c,
          )
          .sort(
            (a, b) =>
              new Date(b.lastMessageAt || b.updatedAt).getTime() -
              new Date(a.lastMessageAt || a.updatedAt).getTime(),
          ),
      );
    } catch (cause: any) {
      setError(cause?.message || "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  const openNewConversationModal = async () => {
    setNewModalOpen(true);
    setLoadingContacts(true);
    try {
      const contacts = await ApiClient.getEligibleMessagingContacts();
      setEligibleContacts(contacts || []);
    } catch (cause: any) {
      setError(cause?.message || "Could not load eligible contacts.");
    } finally {
      setLoadingContacts(false);
    }
  };

  const startConversation = async (contact: EligibleContact) => {
    setStartingId(contact.jobApplicationId);
    setError("");
    try {
      const res = await ApiClient.createOrGetConversation({ jobApplicationId: contact.jobApplicationId });
      const conv: ConversationSummary = res.conversation;
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        return [conv, ...prev];
      });
      setSelectedId(conv.id);
      setNewModalOpen(false);
    } catch (cause: any) {
      setError(cause?.message || "Could not start conversation.");
    } finally {
      setStartingId(null);
    }
  };

  const submitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setReporting(true);
    setError("");
    try {
      const res = await ApiClient.reportConversation(reportTarget.conversationId, {
        messageId: reportTarget.messageId,
        category: reportCategory,
        severity: reportSeverity,
        description: reportDescription.trim(),
      });
      setReportSuccess(res.message || "Report submitted.");
      setReportDescription("");
      window.setTimeout(() => {
        setReportTarget(null);
        setReportSuccess("");
      }, 1500);
    } catch (cause: any) {
      setError(cause?.message || "Could not submit safety report.");
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href={dashboardHref} aria-label="Dashboard">
              <BrandMark />
            </Link>
            <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200 sm:inline-flex">
              {portalLabel}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              href={dashboardHref}
              className="hidden items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Dashboard
            </Link>
            <NotificationBell notificationsHref={notificationsHref} />
            <ThemeToggle />
            <ProfileDropdown initialUser={user} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8">
        {error && (
          <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid flex-1 overflow-hidden rounded-3xl border border-border bg-card shadow-sm lg:grid-cols-[340px_1fr]" style={{ minHeight: "640px", maxHeight: "calc(100vh - 140px)" }}>
          {/* Conversation List Sidebar */}
          <aside className={`flex flex-col border-r border-border ${selectedId ? "hidden lg:flex" : "flex"}`}>
            <div className="border-b border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <h1 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  Messages
                </h1>
                <button
                  type="button"
                  onClick={() => void openNewConversationModal()}
                  className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New chat
                </button>
              </div>
              <div className="relative mt-3">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by contact or job title"
                  className="h-9 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-border">
              {loadingConversations ? (
                <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading conversations...
                </div>
              ) : conversations.length === 0 ? (
                <div className="p-6 text-center">
                  <MessageSquare className="mx-auto h-8 w-8 text-muted-foreground/40" />
                  <p className="mt-2 text-xs font-semibold text-foreground">No conversations yet</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Conversations unlock automatically when an application or hiring relationship exists.
                  </p>
                  <button
                    type="button"
                    onClick={() => void openNewConversationModal()}
                    className="mt-3 inline-flex items-center gap-1 rounded-xl border border-border px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Start from applications
                  </button>
                </div>
              ) : (
                conversations.map((conv) => {
                  const other = conv.otherParticipant;
                  const active = conv.id === selectedId;
                  const avatar = getAvatarUrl(other?.profilePictureUrl);
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedId(conv.id)}
                      className={`flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-muted/60 ${
                        active ? "bg-primary/10" : ""
                      }`}
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-emerald-700 to-blue-600 text-xs font-bold text-white">
                        {avatar ? (
                          <img src={avatar} alt={other?.displayName || "User"} className="h-full w-full object-cover" />
                        ) : (
                          <span>{getUserInitials(other?.displayName)}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-bold text-foreground">
                            {other?.displayName || "LabourLens Member"}
                          </p>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {conv.lastMessageAt ? formatRelativeTime(conv.lastMessageAt) : formatRelativeTime(conv.createdAt)}
                          </span>
                        </div>
                        {conv.jobPosting && (
                          <p className="mt-0.5 truncate text-[10px] font-semibold text-primary">
                            {conv.jobPosting.title}
                          </p>
                        )}
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <p className="truncate text-[11px] text-muted-foreground">
                            {conv.lastMessage ? conv.lastMessage.body : "No messages yet — say hello"}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Active Chat Pane */}
          <section className={`flex flex-col ${selectedId ? "flex" : "hidden lg:flex"}`}>
            {!selectedConversation ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <MessageSquare className="h-12 w-12 text-muted-foreground/30" />
                <h2 className="mt-3 text-base font-bold text-foreground">Select a conversation</h2>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  Choose an existing thread on the left or start a new conversation with an applicant or employer.
                </p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Back to conversation list"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border lg:hidden"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-emerald-700 to-blue-600 text-xs font-bold text-white">
                      {getAvatarUrl(selectedConversation.otherParticipant?.profilePictureUrl) ? (
                        <img
                          src={getAvatarUrl(selectedConversation.otherParticipant?.profilePictureUrl)}
                          alt={selectedConversation.otherParticipant?.displayName || "User"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>{getUserInitials(selectedConversation.otherParticipant?.displayName)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="truncate text-sm font-bold text-foreground">
                          {selectedConversation.otherParticipant?.displayName}
                        </h2>
                        {selectedConversation.otherParticipant?.isVerified && (
                          <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                        )}
                        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[9px] font-bold uppercase text-muted-foreground">
                          {selectedConversation.otherParticipant?.role}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {typingOther ? (
                          <span className="font-semibold text-emerald-600">Typing...</span>
                        ) : selectedConversation.jobPosting ? (
                          <Link href={`/jobs/${selectedConversation.jobPosting.id}`} className="hover:underline">
                            Job: {selectedConversation.jobPosting.title}
                          </Link>
                        ) : (
                          "Direct job conversation"
                        )}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setReportTarget({ conversationId: selectedConversation.id })}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:border-rose-300 hover:text-rose-600"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    Report
                  </button>
                </div>

                {/* Safety reminder */}
                <div className="flex items-center gap-2 border-b border-border bg-amber-50/70 px-4 py-2 text-[11px] text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  <span>Keep job terms clear in chat. Never share passwords, OTPs, or sensitive CNIC numbers.</span>
                </div>

                {/* Message History */}
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {hasMoreMessages && (
                    <div className="text-center">
                      <button
                        type="button"
                        disabled={loadingMessages}
                        onClick={() => void loadMessages(selectedConversation.id, messagePage + 1, true)}
                        className="rounded-full border border-border bg-background px-3.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
                      >
                        {loadingMessages ? "Loading..." : "Load older messages"}
                      </button>
                    </div>
                  )}

                  {loadingMessages && messages.length === 0 ? (
                    <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Loading message history...
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-muted-foreground">
                      No messages in this conversation yet. Send a message below to introduce yourself or discuss job details.
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id} className={`group flex flex-col ${msg.isMine ? "items-end" : "items-start"}`}>
                        <div className="flex items-end gap-1.5 max-w-[85%] sm:max-w-[75%]">
                          {!msg.isMine && (
                            <button
                              type="button"
                              title="Report message"
                              onClick={() => setReportTarget({ conversationId: selectedConversation.id, messageId: msg.id })}
                              className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-muted-foreground hover:text-rose-600 transition"
                            >
                              <Flag className="h-3 w-3" />
                            </button>
                          )}
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm whitespace-pre-wrap break-words ${
                              msg.isMine
                                ? "bg-primary text-primary-foreground rounded-br-sm"
                                : "border border-border bg-muted/60 text-foreground rounded-bl-sm"
                            }`}
                          >
                            {msg.body}
                          </div>
                        </div>
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                          <span>
                            {new Date(msg.sentAt).toLocaleTimeString("en-PK", {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                          {msg.isMine && (
                            msg.isReadByOther ? (
                              <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                                <CheckCheck className="h-3 w-3" /> Read
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="h-3 w-3" /> Sent
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Composer */}
                <form onSubmit={handleSend} className="border-t border-border p-3.5">
                  {selectedConversation.isClosed ? (
                    <p className="rounded-xl bg-muted p-3 text-center text-xs text-muted-foreground">
                      This conversation is closed and no longer accepts messages.
                    </p>
                  ) : (
                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={composerText}
                        onChange={(e) => handleComposerChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            void handleSend();
                          }
                        }}
                        placeholder="Write a message... (Press Enter to send, Shift+Enter for new line)"
                        className="flex-1 resize-none rounded-2xl border border-input bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary sm:text-sm"
                      />
                      <button
                        type="submit"
                        disabled={sending || !composerText.trim()}
                        className="inline-flex h-11 items-center gap-1.5 rounded-2xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                      >
                        {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        <span className="hidden sm:inline">Send</span>
                      </button>
                    </div>
                  )}
                </form>
              </>
            )}
          </section>
        </div>
      </main>

      {/* New Conversation Modal */}
      {newModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold">Start a conversation</h2>
                <p className="text-xs text-muted-foreground">
                  Only contacts with an active application or hiring relationship appear here.
                </p>
              </div>
              <button type="button" onClick={() => setNewModalOpen(false)} aria-label="Close modal">
                <X className="h-5 w-5 text-muted-foreground" />
              </button>
            </div>

            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {loadingContacts ? (
                <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading eligible contacts...
                </div>
              ) : eligibleContacts.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No applications or hiring relationships found yet.
                </p>
              ) : (
                eligibleContacts.map((contact) => (
                  <div
                    key={contact.jobApplicationId}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-foreground">
                        {contact.otherUser.displayName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {contact.jobTitle} · {contact.applicationStatus.replaceAll("_", " ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={startingId === contact.jobApplicationId}
                      onClick={() => void startConversation(contact)}
                      className="shrink-0 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      {startingId === contact.jobApplicationId ? "Opening..." : "Message"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitReport}
            className="w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold">Report {reportTarget.messageId ? "message" : "conversation"}</h2>
              <button type="button" onClick={() => setReportTarget(null)} aria-label="Close report dialog">
                <X className="h-5 w-5 text-muted-foreground" />
              </button>
            </div>

            {reportSuccess ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                {reportSuccess}
              </p>
            ) : (
              <>
                <label className="block text-xs font-semibold">
                  Category
                  <select
                    value={reportCategory}
                    onChange={(e) => setReportCategory(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
                  >
                    <option value="HARASSMENT">Harassment or abusive behavior</option>
                    <option value="MISREPRESENTATION">Scam or misrepresentation</option>
                    <option value="NON_PAYMENT">Payment dispute</option>
                    <option value="SAFETY_HAZARD">Safety concern</option>
                    <option value="NO_SHOW">No-show issue</option>
                    <option value="OTHER">Other concern</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  Severity
                  <select
                    value={reportSeverity}
                    onChange={(e) => setReportSeverity(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-input bg-background px-3 text-xs"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  Details (minimum 10 characters)
                  <textarea
                    required
                    minLength={10}
                    maxLength={1500}
                    rows={4}
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    placeholder="Describe the issue clearly for our Trust & Safety team."
                    className="mt-1 w-full rounded-xl border border-input bg-background p-3 text-xs"
                  />
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    className="rounded-xl border border-border px-4 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reporting || reportDescription.trim().length < 10}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    {reporting ? "Submitting..." : "Submit report"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
