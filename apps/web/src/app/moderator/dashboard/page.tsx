"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  ShieldCheck,
  FileCheck2,
  AlertTriangle,
  Users,
  Search,
  Loader2,
  ArrowRight,
  UserCheck,
  Sliders,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileDropdown } from "@/components/profile-dropdown";
import { ApiClient } from "@/lib/api";

export default function ModeratorDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const currentUser = await ApiClient.getMe();
        if (!currentUser || (!currentUser.roles?.includes("MODERATOR") && !currentUser.roles?.includes("ADMIN"))) {
          router.replace("/login?redirect=%2Fmoderator%2Fdashboard");
          return;
        }
        setUser(currentUser);
        const complete = await ApiClient.getCompleteProfile();
        setProfile(complete);
      } catch {
        router.replace("/login?redirect=%2Fmoderator%2Fdashboard");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
          <p className="text-xs text-muted-foreground font-medium">Loading Moderator Console...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/" aria-label="LabourLens Home">
              <BrandMark />
            </Link>
            <div className="hidden sm:flex items-center gap-2 border-l border-border pl-4">
              <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-purple-800 dark:border-purple-900 dark:bg-purple-950 dark:text-purple-200">
                <ShieldAlert className="h-3 w-3" /> Moderator
              </span>
              <span className="text-xs text-muted-foreground font-medium">Trust & Safety Operations</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>My Profile</span>
            </Link>
            <ProfileDropdown initialUser={user} />
          </div>
        </div>
      </header>

      {/* Main Moderator Hub */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 flex-1 w-full space-y-6">
        {/* Banner */}
        <div className="rounded-3xl border border-border bg-card p-7 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                Trust, Verification & Moderation
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Moderator Operations Dashboard
              </h1>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed max-w-2xl">
                Review submitted worker CNICs, police verification certificates, evaluate disputes, and maintain platform integrity across Pakistan.
              </p>
            </div>
            <Link
              href="/profile?tab=professional"
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-purple-700 transition shrink-0"
            >
              <span>Moderator Profile & ID</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Operational Modules */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-foreground">Document Review Queue</h3>
                <p className="text-[11px] text-muted-foreground">NADRA CNIC & Trade Evidence</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Examine uploaded identity documents, NAVTTC/TEVTA trade certifications, and ensure photos match self-reported profiles.
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Status</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Queue Operational</span>
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-foreground">Disputes & Complaints</h3>
                <p className="text-[11px] text-muted-foreground">Employer / Worker Reports</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Investigate filed behavioral complaints, non-payment allegations, safety violations, and implement moderation actions.
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Oversight</span>
              <span className="font-semibold text-purple-600 dark:text-purple-400">Active</span>
            </div>
          </div>

          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-foreground">Account Governance</h3>
                <p className="text-[11px] text-muted-foreground">Trust & Safety Guidelines</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Moderators adhere to strict operational guidelines. Sensitive data is masked and all moderation decisions are audit logged.
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Audit Logging</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">Enforced</span>
            </div>
          </div>
        </div>

        {/* Quick Profile Overview for Moderator */}
        {profile && (
          <div className="rounded-3xl border border-border bg-card p-6 shadow-sm">
            <h3 className="text-sm font-bold text-foreground mb-3">Your Moderator Credentials</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3 bg-muted/40 rounded-2xl border border-border">
                <span className="text-muted-foreground font-semibold">Moderator ID</span>
                <p className="font-mono text-xs font-bold text-foreground mt-1 truncate">{profile.id}</p>
              </div>
              <div className="p-3 bg-muted/40 rounded-2xl border border-border">
                <span className="text-muted-foreground font-semibold">Display Name</span>
                <p className="text-xs font-bold text-foreground mt-1">{profile.displayName || "Moderator"}</p>
              </div>
              <div className="p-3 bg-muted/40 rounded-2xl border border-border">
                <span className="text-muted-foreground font-semibold">Assigned Region</span>
                <p className="text-xs font-bold text-foreground mt-1">{profile.address?.city || "Federal / Islamabad"}</p>
              </div>
              <div className="p-3 bg-muted/40 rounded-2xl border border-border">
                <span className="text-muted-foreground font-semibold">Profile Completion</span>
                <p className="text-xs font-bold text-primary mt-1">{profile.completion?.percentage || 0}%</p>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Safety Notice */}
      <footer className="mt-12 border-t border-border bg-card py-6">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-2xl items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Safety Notice:</strong> LabourLens conducts identity and document verification to enhance transparency.
              However, verification does NOT guarantee personal safety or service outcome. Always exercise independent judgment.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
