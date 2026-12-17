"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity, AlertTriangle, BriefcaseBusiness, Clock3, FileCheck2, LayoutDashboard,
  Loader2, LogOut, RefreshCw, ShieldCheck, Users, UserRound, Wrench,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileDropdown } from "@/components/profile-dropdown";
import { ApiClient } from "@/lib/api";

type Overview = {
  generatedAt: string;
  metrics: {
    users: { total: number; employers: number; workers: number; active: number; inactive: number; suspended: number; banned: number; newToday: number; newThisWeek: number; newThisMonth: number };
    jobs: { total: number; active: number; pending: number };
    applications: { total: number; pending: number; accepted: number; rejected: number };
    hires: { total: number; completed: number; cancelled: number };
    complaints: { total: number; pending: number };
    verifications: { pending: number };
    matching: { requests: number };
  };
  recent: {
    users: Array<{ id: string; name: string; status: string; createdAt: string; roles: string[] }>;
    jobs: Array<{ id: string; title: string; status: string; createdAt: string; employerProfile: { displayName: string }; address: { city: string } }>;
    applications: Array<{ id: string; status: string; appliedAt: string; jobPosting: { title: string }; workerProfile: { displayName: string } }>;
    complaints: Array<{ id: string; category: string; severity: string; status: string; createdAt: string }>;
    verifications: Array<{ id: string; verificationType: string; verificationStatus: string; createdAt: string; user: { displayName: string | null } }>;
    adminActivity: Array<{ id: string; actionVerb: string; targetEntityType: string; timestamp: string; actorUser: { displayName: string | null } | null }>;
  };
  trends: { registrations: Array<{ day: string; count: number }> };
};

const navItems = [
  ["overview", "Overview", LayoutDashboard],
  ["/admin/users", "Users", Users],
  ["jobs", "Recent jobs", BriefcaseBusiness],
  ["applications", "Recent applications", FileCheck2],
  ["verifications", "Evidence queue", ShieldCheck],
  ["complaints", "Complaints queue", AlertTriangle],
] as const;

const number = new Intl.NumberFormat("en-PK");
const formatDate = (value: string) => new Date(value).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<{ displayName?: string; email?: string; roles?: string[] } | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/admin/overview", { credentials: "same-origin", cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        setLoading(false);
        router.replace("/login?redirect=%2Fadmin%2Fdashboard");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.message || "Could not load live dashboard data. Check that the LabourLens API and database are available.");
      }
      setOverview(await response.json());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let mounted = true;
    ApiClient.getMe()
      .then((currentUser) => {
        if (!mounted) return;
        if (!currentUser || !currentUser.roles?.includes("ADMIN")) {
          setLoading(false);
          router.replace("/login?redirect=%2Fadmin%2Fdashboard");
          return;
        }
        setUser(currentUser);
        void loadOverview();
      })
      .catch(() => {
        if (!mounted) return;
        setLoading(false);
        setError("Unable to verify Administrator session. Please ensure you are logged in.");
      });
    return () => {
      mounted = false;
    };
  }, [loadOverview, router]);

  async function signOut() {
    await ApiClient.logout();
    router.replace("/login");
  }

  const registrations = overview?.trends.registrations || [];
  const maxRegistrations = Math.max(1, ...registrations.map((point) => point.count));
  const points = registrations.map((point, index) => `${(index / Math.max(registrations.length - 1, 1)) * 100},${100 - (point.count / maxRegistrations) * 88}`).join(" ");

  return <div className="min-h-screen bg-background text-foreground lg:flex">
    <aside className="border-b border-border bg-card lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
      <div className="flex h-16 items-center justify-between px-5 lg:h-[76px] lg:border-b lg:border-border"><Link href="/" aria-label="LabourLens home"><BrandMark /></Link><span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200">Admin</span></div>
      <nav aria-label="Admin dashboard" className="flex gap-1 overflow-x-auto p-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:p-4">
        {navItems.map(([id, label, Icon]) => id.startsWith("/") ? <Link key={id} href={id} className="flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:w-full"><Icon className="h-4 w-4" />{label}</Link> : <a key={id} href={`#${id}`} className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${id === "overview" ? "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}><Icon className="h-4 w-4" />{label}{id === "verifications" && overview?.metrics.verifications.pending ? <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800 dark:bg-amber-950 dark:text-amber-200">{overview.metrics.verifications.pending}</span> : null}</a>)}
        <div className="hidden border-t border-border pt-4 lg:mt-auto lg:block"><p className="px-3 text-[10px] font-semibold uppercase tracking-[.14em] text-muted-foreground">System access</p><p className="mt-2 px-3 text-xs text-muted-foreground">Administrator controls require an active admin session.</p></div>
      </nav>
    </aside>

    <div className="min-w-0 flex-1 lg:pl-64">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur sm:px-7">
        <p className="hidden text-xs text-muted-foreground sm:block">Database-backed platform overview</p>
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <ProfileDropdown initialUser={user} />
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] space-y-6 p-4 sm:p-7">
        <section id="overview" className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Platform governance</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Overview</h1><p className="mt-1 text-sm text-muted-foreground">A live view of LabourLens marketplace activity.</p></div><div className="flex items-center gap-3"><span className="text-[11px] text-muted-foreground">{overview ? `Updated ${new Date(overview.generatedAt).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" })}` : "Waiting for data"}</span><button onClick={() => { setLoading(true); void loadOverview(); }} className="flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted" disabled={loading}><RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />Refresh</button></div></section>

        {error && <div role="alert" className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><div><p className="font-semibold">Dashboard data unavailable</p><p className="mt-1">{error}</p><button onClick={() => { setLoading(true); void loadOverview(); }} className="mt-2 font-semibold underline">Try again</button></div></div>}

        {loading && !overview ? <div className="flex min-h-64 items-center justify-center rounded-2xl border border-border bg-card"><Loader2 className="h-5 w-5 animate-spin text-primary" /><span className="ml-2 text-sm text-muted-foreground">Loading live platform data…</span></div> : overview && <>
          <section aria-label="Platform metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Registered users" value={overview.metrics.users.total} detail={`${number.format(overview.metrics.users.newThisMonth)} joined in 30 days`} icon={Users} accent="blue" />
            <MetricCard label="Active job listings" value={overview.metrics.jobs.active} detail={`${number.format(overview.metrics.jobs.total)} total listings`} icon={BriefcaseBusiness} accent="green" />
            <MetricCard label="Applications" value={overview.metrics.applications.total} detail={`${number.format(overview.metrics.applications.pending)} awaiting review`} icon={FileCheck2} accent="violet" />
            <MetricCard label="Pending reviews" value={overview.metrics.verifications.pending + overview.metrics.complaints.pending} detail={`${overview.metrics.verifications.pending} evidence · ${overview.metrics.complaints.pending} complaints`} icon={Clock3} accent="amber" />
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.5fr_1fr]"><article className="rounded-2xl border border-border bg-card p-5 sm:p-6"><div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-foreground">Registration activity</h2><p className="mt-1 text-xs text-muted-foreground">Daily account registrations · last 30 days</p></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">Database records</span></div><div className="mt-6 h-44 w-full"><svg aria-label="Daily registration trend chart" role="img" viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible"><defs><linearGradient id="registrationFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3b82f6" stopOpacity=".22" /><stop offset="100%" stopColor="#3b82f6" stopOpacity="0" /></linearGradient></defs><polygon points={`0,100 ${points} 100,100`} fill="url(#registrationFill)" /><polyline points={points} fill="none" stroke="#3b82f6" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />{registrations.map((point, index) => <circle key={point.day} cx={(index / Math.max(registrations.length - 1, 1)) * 100} cy={100 - (point.count / maxRegistrations) * 88} r="1.1" fill="#3b82f6" />)}</svg></div><div className="mt-2 flex justify-between text-[10px] text-muted-foreground"><span>{registrations[0]?.day}</span><span>Daily sign-ups</span><span>{registrations.at(-1)?.day}</span></div></article>
            <article className="rounded-2xl border border-border bg-card p-5 sm:p-6"><h2 className="text-sm font-semibold text-foreground">Marketplace snapshot</h2><p className="mt-1 text-xs text-muted-foreground">Current account and transaction totals</p><div className="mt-5 space-y-4"><Breakdown label="Workers" value={overview.metrics.users.workers} total={overview.metrics.users.total} color="bg-emerald-500" /><Breakdown label="Employers" value={overview.metrics.users.employers} total={overview.metrics.users.total} color="bg-blue-500" /><Breakdown label="Completed hires" value={overview.metrics.hires.completed} total={overview.metrics.hires.total} color="bg-violet-500" /></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4"><MiniMetric label="Suspended" value={overview.metrics.users.suspended} /><MiniMetric label="Banned" value={overview.metrics.users.banned} /><MiniMetric label="Complaints" value={overview.metrics.complaints.total} /><MiniMetric label="AI match runs" value={overview.metrics.matching.requests} /></div></article></section>

          <section className="grid gap-4 xl:grid-cols-2"><DataPanel id="users" title="Recent registrations" subtitle={`${number.format(overview.metrics.users.newToday)} new today · ${number.format(overview.metrics.users.newThisWeek)} this week`} empty="No registered users yet.">{overview.recent.users.map((entry) => <div key={entry.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"><UserRound className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{entry.name}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{entry.roles.join(", ") || "No role"} · {formatDate(entry.createdAt)}</p></div><StatusBadge status={entry.status} /></div>)}</DataPanel>
            <DataPanel id="jobs" title="Recent job postings" subtitle={`${number.format(overview.metrics.jobs.active)} active listings`} empty="No job postings yet.">{overview.recent.jobs.map((job) => <div key={job.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><Wrench className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{job.title}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{job.employerProfile.displayName} · {job.address.city}</p></div><StatusBadge status={job.status} /></div>)}</DataPanel>
            <DataPanel id="applications" title="Recent applications" subtitle={`${number.format(overview.metrics.applications.pending)} awaiting employer review`} empty="No applications have been submitted.">{overview.recent.applications.map((application) => <div key={application.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200"><FileCheck2 className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{application.workerProfile.displayName} · {application.jobPosting.title}</p><p className="mt-0.5 text-[10px] text-muted-foreground">Applied {formatDate(application.appliedAt)}</p></div><StatusBadge status={application.status} /></div>)}</DataPanel>
            <DataPanel id="verifications" title="Evidence review queue" subtitle={`${number.format(overview.metrics.verifications.pending)} awaiting review`} empty="No evidence is waiting for review.">{overview.recent.verifications.map((record) => <div key={record.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200"><ShieldCheck className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{record.user.displayName || "Unnamed user"} · {record.verificationType.replaceAll("_", " ")}</p><p className="mt-0.5 text-[10px] text-muted-foreground">Submitted {formatDate(record.createdAt)} · evidence review only</p></div><StatusBadge status={record.verificationStatus} /></div>)}</DataPanel>
            <DataPanel id="complaints" title="Recent complaints" subtitle={`${number.format(overview.metrics.complaints.pending)} open complaints`} empty="No complaints are recorded.">{overview.recent.complaints.map((complaint) => <div key={complaint.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200"><AlertTriangle className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{complaint.category.replaceAll("_", " ")}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{complaint.severity} priority · {formatDate(complaint.createdAt)}</p></div><StatusBadge status={complaint.status} /></div>)}</DataPanel>
            <DataPanel title="Administrator activity" subtitle="Latest recorded audit events" empty="No administrator actions are recorded yet.">{overview.recent.adminActivity.map((event) => <div key={event.id} className="flex items-center gap-3 border-t border-border py-3 first:border-0"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Activity className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-foreground">{event.actionVerb.replaceAll("_", " ")}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{event.actorUser?.displayName || "System"} · {event.targetEntityType}</p></div><span className="text-[10px] text-muted-foreground">{formatDate(event.timestamp)}</span></div>)}</DataPanel>
          </section>
          <footer className="flex flex-col justify-between gap-2 border-t border-border py-4 text-[10px] text-muted-foreground sm:flex-row"><span>LabourLens Admin · Aggregated from current database records</span><span>Evidence status describes submitted material; it does not certify identity or background.</span></footer>
        </>}
      </main>
    </div>
  </div>;
}

function MetricCard({ label, value, detail, icon: Icon, accent }: { label: string; value: number; detail: string; icon: typeof Users; accent: "blue" | "green" | "violet" | "amber" }) {
  const styles = { blue: "bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200", green: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", violet: "bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200", amber: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" };
  return <article className="rounded-2xl border border-border bg-card p-5"><div className="flex items-center justify-between"><p className="text-xs font-semibold text-muted-foreground">{label}</p><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${styles[accent]}`}><Icon className="h-4 w-4" /></span></div><p className="mt-4 text-3xl font-bold tracking-tight text-foreground">{number.format(value)}</p><p className="mt-1 text-[10px] text-muted-foreground">{detail}</p></article>;
}

function Breakdown({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const percent = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return <div><div className="mb-1.5 flex justify-between text-xs"><span className="text-muted-foreground">{label}</span><span className="font-semibold text-foreground">{number.format(value)} <span className="font-normal text-muted-foreground">({percent}%)</span></span></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} /></div></div>;
}

function MiniMetric({ label, value }: { label: string; value: number }) {
  return <div><p className="text-lg font-bold text-foreground">{number.format(value)}</p><p className="text-[10px] text-muted-foreground">{label}</p></div>;
}

function DataPanel({ id, title, subtitle, empty, children }: { id?: string; title: string; subtitle: string; empty: string; children: React.ReactNode }) {
  const hasItems = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return <article id={id} className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-6"><div className="mb-3"><h2 className="text-sm font-semibold text-foreground">{title}</h2><p className="mt-1 text-[10px] text-muted-foreground">{subtitle}</p></div>{hasItems ? children : <p className="border-t border-border py-6 text-center text-xs text-muted-foreground">{empty}</p>}</article>;
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const style = ["active", "published", "completed", "verified", "hired"].includes(normalized) ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : ["pending", "in_review", "applied", "open", "draft"].includes(normalized) ? "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" : ["suspended", "banned", "rejected", "cancelled", "dismissed"].includes(normalized) ? "bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200" : "bg-muted text-muted-foreground";
  return <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold ${style}`}>{status.replaceAll("_", " ")}</span>;
}
