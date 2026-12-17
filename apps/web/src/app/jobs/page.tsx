"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Search, MapPin, Wallet, Bookmark, BriefcaseBusiness } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ApiClient } from "@/lib/api";

export default function JobsPage() {
  const [filters, setFilters] = useState({ q: "", city: "", categoryId: "", engagementType: "", schedule: "", sortBy: "createdAt" });
  const [categories, setCategories] = useState<any[]>([]);
  const [results, setResults] = useState<any>({ items: [], page: 1, totalPages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    try {
      setLoading(true); setError("");
      const [jobs, cats] = await Promise.all([ApiClient.listJobs({ ...filters, page, limit: 12 }), ApiClient.getCategories()]);
      setResults(jobs); setCategories(cats);
    } catch (cause: any) {
      setError(cause.message || "Could not load job listings.");
    } finally { setLoading(false); }
  }, [filters, page]);
  useEffect(() => { void load(); }, [load]);

  const toggleSave = async (job: any) => {
    try {
      if (job.isSaved) await ApiClient.unsaveJob(job.id);
      else await ApiClient.saveJob(job.id);
      setResults((current: any) => ({ ...current, items: current.items.map((item: any) => item.id === job.id ? { ...item, isSaved: !item.isSaved } : item) }));
    } catch { window.location.href = "/login"; }
  };

  return <>
    <SiteHeader />
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-800">LabourLens marketplace</p><h1 className="mt-2 text-3xl font-semibold text-slate-900">Find work that fits</h1><p className="mt-2 text-sm text-slate-600">Browse live jobs published by employers.</p></div>
          <Link href="/worker/saved-jobs" className="secondary-button w-fit"><Bookmark className="h-4 w-4" /> Saved jobs</Link>
        </div>
        <form onSubmit={event => { event.preventDefault(); setPage(1); void load(); }} className="mt-7 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3"><Search className="h-4 w-4 text-slate-400"/><input value={filters.q} onChange={e => setFilters({ ...filters, q: e.target.value })} placeholder="Title or skill" className="w-full py-2.5 text-sm outline-none" /></label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3"><MapPin className="h-4 w-4 text-slate-400"/><input value={filters.city} onChange={e => setFilters({ ...filters, city: e.target.value })} placeholder="City" className="w-full py-2.5 text-sm outline-none" /></label>
          <select value={filters.categoryId} onChange={e => setFilters({ ...filters, categoryId: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">All categories</option>{categories.map(category => <option key={category.id} value={category.id}>{category.nameEn}</option>)}</select>
          <select value={filters.engagementType} onChange={e => setFilters({ ...filters, engagementType: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">All work types</option>{["HOURLY", "DAILY", "PROJECT"].map(type => <option key={type} value={type}>{type.toLowerCase()}</option>)}</select>
          <select value={filters.schedule} onChange={e => setFilters({ ...filters, schedule: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="">Any schedule</option>{["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(day => <option key={day}>{day}</option>)}</select>
          <select value={filters.sortBy} onChange={e => setFilters({ ...filters, sortBy: e.target.value })} className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="createdAt">Newest first</option><option value="payMinMinor">Compensation</option><option value="title">Title</option></select>
          <button className="primary-button justify-center lg:col-span-2"><Search className="h-4 w-4"/> Search jobs</button>
        </form>
        <div className="mt-6 flex items-center justify-between text-sm text-slate-500"><span>{results.total} published jobs</span></div>
        {error && <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
        {loading ? <div className="mt-6 grid gap-4 md:grid-cols-2"><div className="h-48 animate-pulse rounded-2xl bg-slate-200"/><div className="h-48 animate-pulse rounded-2xl bg-slate-200"/></div>
        : results.items.length === 0 ? <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><BriefcaseBusiness className="mx-auto h-8 w-8 text-slate-400"/><h2 className="mt-3 font-semibold text-slate-800">No matching jobs yet</h2><p className="mt-1 text-sm text-slate-500">Try changing your filters or check back later.</p></div>
        : <div className="mt-5 grid gap-4 md:grid-cols-2">{results.items.map((job: any) => <article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3"><div><span className="text-xs font-semibold text-emerald-800">{job.category.nameEn}</span><h2 className="mt-1 text-lg font-semibold text-slate-900"><Link href={`/jobs/${job.id}`}>{job.title}</Link></h2><p className="mt-1 text-sm text-slate-500">{job.employerProfile.displayName}</p></div><button type="button" aria-label={job.isSaved ? "Remove saved job" : "Save job"} onClick={() => void toggleSave(job)} className="rounded-full border border-slate-200 p-2 text-slate-600 hover:text-emerald-800"><Bookmark className={`h-4 w-4 ${job.isSaved ? "fill-emerald-700 text-emerald-700" : ""}`}/></button></div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5"/>{job.address.locality}, {job.address.city}</span><span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5"/>PKR {job.payMinMinor.toLocaleString()}–{job.payMaxMinor.toLocaleString()} / {job.payPeriod.toLowerCase()}</span><span>{job.requiredWorkersCount} worker{job.requiredWorkersCount > 1 ? "s" : ""}</span></div>
          <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-600">{job.description}</p><Link href={`/jobs/${job.id}`} className="mt-4 inline-flex text-sm font-semibold text-emerald-800">View details →</Link>
        </article>)}</div>}
        <div className="mt-7 flex items-center justify-center gap-3"><button disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)} className="secondary-button disabled:opacity-40">Previous</button><span className="text-sm text-slate-600">Page {results.page || page} of {Math.max(1, results.totalPages)}</span><button disabled={page >= results.totalPages || loading} onClick={() => setPage(value => value + 1)} className="secondary-button disabled:opacity-40">Next</button></div>
      </div>
    </main><SiteFooter/>
  </>;
}
