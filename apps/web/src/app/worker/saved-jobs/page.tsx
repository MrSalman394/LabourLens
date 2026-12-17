"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiClient } from "@/lib/api";

export default function SavedJobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = async () => {
    try { setJobs(await ApiClient.getSavedJobs()); }
    catch (cause: any) { setError(cause.message || "Sign in as a worker to view saved jobs."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const remove = async (id: string) => {
    try { await ApiClient.unsaveJob(id); await refresh(); }
    catch (cause: any) { setError(cause.message || "Could not remove saved job."); }
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-7"><div className="mx-auto max-w-4xl"><Link href="/jobs" className="text-sm text-slate-600">← Browse jobs</Link><h1 className="mt-3 text-3xl font-semibold text-slate-900">Saved jobs</h1>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {loading ? <div className="mt-6 h-48 animate-pulse rounded-2xl bg-slate-200"/> : !jobs.length ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><p className="text-slate-700">No saved jobs yet.</p><Link href="/jobs" className="mt-3 inline-block text-sm font-semibold text-emerald-800">Explore available work</Link></div> : <div className="mt-6 space-y-3">{jobs.map(job => <article key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5"><div><Link href={`/jobs/${job.id}`} className="font-semibold text-slate-900">{job.title}</Link><p className="mt-1 text-sm text-slate-500">{job.address.city} · PKR {job.payMinMinor.toLocaleString()}–{job.payMaxMinor.toLocaleString()} / {job.payPeriod.toLowerCase()}</p></div><button onClick={() => void remove(job.id)} className="text-sm font-medium text-slate-600 hover:text-rose-700">Remove</button></article>)}</div>}
  </div></main>;
}
