"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Search, ShieldCheck, Users } from "lucide-react";
import { ApiClient } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileDropdown } from "@/components/profile-dropdown";
import { BrandMark } from "@/components/brand-mark";

type UserRow = { id: string; displayName: string; email: string | null; cnicMasked: string | null; status: string; createdAt: string; roles: string[] };
type UserResponse = { items: UserRow[]; page: number; limit: number; total: number; pages: number };

export default function AdminUsersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<UserResponse | null>(null);
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authorized, setAuthorized] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), limit: "25" });
    if (searchTerm.trim()) params.set("q", searchTerm.trim());
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    try {
      const response = await fetch(`/api/admin/users?${params}`, { credentials: "same-origin", cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        setLoading(false);
        router.replace("/login?redirect=%2Fadmin%2Fusers");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.message || "Could not load the user directory. Check that the API is available.");
      }
      setRows(await response.json());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load users.");
    } finally { setLoading(false); }
  }, [page, searchTerm, role, status, router]);

  useEffect(() => {
    let mounted = true;
    ApiClient.getMe().then((user) => {
      if (!mounted) return;
      if (!user?.roles?.includes("ADMIN")) {
        setLoading(false);
        router.replace("/login?redirect=%2Fadmin%2Fusers");
        return;
      }
      setAuthorized(true);
    }).catch(() => {
      if (mounted) {
        setLoading(false);
        setError("Unable to verify Administrator session.");
      }
    });
    return () => { mounted = false; };
  }, [router]);

  useEffect(() => { if (authorized) void loadUsers(); }, [authorized, loadUsers]);

  function submitSearch(event: FormEvent) { event.preventDefault(); setPage(1); setSearchTerm(query); }

  return <div className="min-h-screen bg-background text-foreground"><header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur sm:px-7"><Link href="/admin/dashboard" aria-label="Admin overview"><BrandMark /></Link><div className="flex items-center gap-3"><ThemeToggle /><ProfileDropdown /></div></header><main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-7"><Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline"><ArrowLeft className="h-4 w-4" />Back to overview</Link><section><p className="text-xs font-semibold uppercase tracking-[.16em] text-primary">Phase 2 · User management</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">User directory</h1><p className="mt-1 text-sm text-muted-foreground">Search and review account status. Sensitive CNIC values are masked.</p></section>
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5"><form onSubmit={submitSearch} className="grid gap-3 md:grid-cols-[1fr_180px_200px_auto]"><label className="relative"><span className="sr-only">Search users</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email, or full CNIC" className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /></label><label><span className="sr-only">Filter by role</span><select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"><option value="">All roles</option><option value="ADMIN">Admin</option><option value="MODERATOR">Moderator</option><option value="EMPLOYER">Employer</option><option value="WORKER">Worker</option></select></label><label><span className="sr-only">Filter by account status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground"><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="PENDING_VERIFICATION">Pending verification</option><option value="SUSPENDED">Suspended</option><option value="BANNED">Banned</option><option value="DEACTIVATED">Deactivated</option></select></label><button type="submit" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90"><Search className="h-4 w-4" />Search</button></form></section>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error}<button onClick={() => void loadUsers()} className="ml-2 underline">Retry</button></div>}
    <section className="overflow-hidden rounded-2xl border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-5"><div><h2 className="text-sm font-semibold">Accounts</h2><p className="mt-1 text-xs text-muted-foreground">{rows ? `${rows.total.toLocaleString()} matching accounts` : "Loading accounts"}</p></div><Users className="h-5 w-5 text-muted-foreground" /></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-muted text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-5 py-3 font-semibold">Account</th><th className="px-4 py-3 font-semibold">CNIC</th><th className="px-4 py-3 font-semibold">Role</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 font-semibold">Registered</th><th className="px-4 py-3 font-semibold">Access</th></tr></thead><tbody className="divide-y divide-border">{rows?.items.map((user) => <tr key={user.id} className="hover:bg-muted/50"><td className="px-5 py-3"><p className="font-semibold text-foreground">{user.displayName}</p><p className="mt-1 text-[10px] text-muted-foreground">{user.email || "No email on file"}</p></td><td className="px-4 py-3 font-mono text-muted-foreground">{user.cnicMasked || "Not provided"}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1">{user.roles.map((item) => <span key={item} className="rounded-full bg-blue-50 px-2 py-1 text-[9px] font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-200">{item}</span>)}</div></td><td className="px-4 py-3"><Status status={user.status} /></td><td className="px-4 py-3 text-muted-foreground">{new Date(user.createdAt).toLocaleDateString("en-PK")}</td><td className="px-4 py-3"><span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5" />Read only</span></td></tr>)}</tbody></table>{loading && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading accounts</div>}{!loading && rows?.items.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">No matching accounts found.</p>}</div><div className="flex items-center justify-between border-t border-border px-4 py-3"><p className="text-[10px] text-muted-foreground">Page {rows?.page || 1} of {Math.max(1, rows?.pages || 1)}</p><div className="flex gap-2"><button disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)} className="flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs disabled:opacity-50"><ChevronLeft className="h-4 w-4" />Previous</button><button disabled={!rows || page >= rows.pages || loading} onClick={() => setPage((current) => current + 1)} className="flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs disabled:opacity-50">Next<ChevronRight className="h-4 w-4" /></button></div></div></section>
    <p className="flex items-start gap-2 text-[11px] leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Account actions such as suspension, credential reset, and profile edits are not enabled from this read-only directory.</p></main></div>;
}

function Status({ status }: { status: string }) {
  const positive = status === "ACTIVE";
  const danger = status === "SUSPENDED" || status === "BANNED";
  const classes = positive ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : danger ? "bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200" : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
  return <span className={`rounded-full px-2 py-1 text-[9px] font-semibold ${classes}`}>{status.replaceAll("_", " ")}</span>;
}
