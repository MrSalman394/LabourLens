"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  UserCheck,
  Settings,
  ShieldCheck,
  KeyRound,
  Bell,
  LogOut,
  ChevronDown,
  Building2,
  Wrench,
  ShieldAlert,
  MessageSquare,
} from "lucide-react";
import { ApiClient } from "@/lib/api";

export function getAvatarUrl(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  const baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
  return `${baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
}

export function getUserInitials(name?: string | null, email?: string | null): string {
  if (name && name.trim()) {
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email && email.trim()) {
    return email.slice(0, 2).toUpperCase();
  }
  return "LL";
}

interface ProfileDropdownProps {
  initialUser?: any;
}

export function ProfileDropdown({ initialUser }: ProfileDropdownProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState<any>(initialUser || null);
  const [imgError, setImgError] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialUser) {
      setUser(initialUser);
      return;
    }
    const cached = ApiClient.getCurrentUser();
    if (cached) setUser(cached);

    ApiClient.getMe().then((me) => {
      if (me) setUser(me);
    }).catch(() => {});
  }, [initialUser]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await ApiClient.logout();
      router.push("/login");
    } catch {
      router.push("/login");
    }
  };

  if (!user) return null;

  const roles: string[] = user.roles || [];
  const primaryRole = roles[0] || "USER";

  const displayName = user.displayName || user.workerProfile?.displayName || user.employerProfile?.displayName || user.email || "User";
  const initials = getUserInitials(displayName, user.email);
  const rawAvatar = user.profilePictureUrl || user.workerProfile?.profilePictureUrl || user.employerProfile?.profilePictureUrl;
  const avatarUrl = getAvatarUrl(rawAvatar);

  // Role badge theme colors
  let roleBadgeClass = "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
  let roleIcon = <User className="h-3 w-3" />;
  if (roles.includes("ADMIN")) {
    roleBadgeClass = "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950 dark:text-rose-200 dark:border-rose-900";
    roleIcon = <ShieldCheck className="h-3 w-3 text-rose-600 dark:text-rose-400" />;
  } else if (roles.includes("MODERATOR")) {
    roleBadgeClass = "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-200 dark:border-purple-900";
    roleIcon = <ShieldAlert className="h-3 w-3 text-purple-600 dark:text-purple-400" />;
  } else if (roles.includes("EMPLOYER")) {
    roleBadgeClass = "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-900";
    roleIcon = <Building2 className="h-3 w-3 text-blue-600 dark:text-blue-400" />;
  } else if (roles.includes("WORKER")) {
    roleBadgeClass = "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-900";
    roleIcon = <Wrench className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />;
  }

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="flex items-center gap-2.5 rounded-full border border-border bg-card p-1.5 pr-3 text-left transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-emerald-700 to-blue-600 text-xs font-bold text-white shadow-sm">
          {avatarUrl && !imgError ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-full w-full object-cover"
              onError={() => setImgError(true)}
            />
          ) : (
            <span>{initials}</span>
          )}
        </div>

        <div className="hidden text-left sm:block">
          <p className="max-w-[130px] truncate text-xs font-semibold leading-none text-foreground">
            {displayName}
          </p>
          <span className="mt-0.5 inline-block text-[10px] uppercase tracking-wider text-muted-foreground">
            {primaryRole}
          </span>
        </div>

        <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 origin-top-right rounded-2xl border border-border bg-card p-2 text-foreground shadow-xl ring-1 ring-black/5 dark:ring-white/10 z-50 animate-in fade-in zoom-in-95 duration-100">
          {/* Menu Header */}
          <div className="border-b border-border px-3 py-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-emerald-700 to-blue-600 text-sm font-bold text-white shadow-sm">
                {avatarUrl && !imgError ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="h-full w-full object-cover"
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-foreground">{displayName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{user.email || "Verified Member"}</p>
                <div className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${roleBadgeClass}`}>
                  {roleIcon}
                  <span>{primaryRole}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="space-y-0.5 py-1.5 text-xs">
            <Link
              href="/profile?tab=overview"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <User className="h-4 w-4 text-primary" />
              <span>View Profile</span>
            </Link>

            <Link
              href="/profile?tab=personal"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Edit Profile</span>
            </Link>

            <Link
              href="/profile?tab=account"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <Settings className="h-4 w-4 text-slate-500" />
              <span>Account Settings</span>
            </Link>

            <Link
              href="/profile?tab=security"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>Security Settings</span>
            </Link>

            <Link
              href="/profile?tab=security&action=password"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <span>Change Password</span>
            </Link>

            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <Bell className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              <span>Notification Inbox</span>
            </Link>

            {(roles.includes("EMPLOYER") || roles.includes("WORKER")) && (
              <Link
                href={roles.includes("EMPLOYER") ? "/employer/messages" : "/worker/messages"}
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
              >
                <MessageSquare className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Messages</span>
              </Link>
            )}

            <Link
              href="/profile?tab=notifications"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground transition"
            >
              <Bell className="h-4 w-4 text-slate-500" />
              <span>Notification Preferences</span>
            </Link>
          </div>

          {/* Footer / Logout */}
          <div className="border-t border-border pt-1">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                handleLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 transition"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
