"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiClient } from "@/lib/api";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { MessagesNavLink } from "@/components/messaging/messages-nav-link";

const transitions: Record<string, string[]> = {
  DRAFT: ["PUBLISHED", "CANCELLED"],
  PUBLISHED: ["PAUSED", "FILLED", "CLOSED", "CANCELLED"],
  PAUSED: ["PUBLISHED", "CLOSED", "CANCELLED"],
  IN_SELECTION: ["PAUSED", "FILLED", "CLOSED", "CANCELLED"],
  FILLED: ["CLOSED", "COMPLETED"],
};

export default function EmployerJobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = async () => {
    try { setError(""); setJobs(await ApiClient.getMyJobs()); }
    catch (cause: any) { setError(cause.message || "Unable to load your jobs."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const transition = async (id: string, status: string) => {
    try { await ApiClient.transitionJob(id, status); await refresh(); }
    catch (cause: any) { setError(cause.message || "Could not update job status."); }
  };
  const deleteDraft = async (id: string) => {
    if (!window.confirm("Delete this draft job?")) return;
    try { await ApiClient.deleteDraftJob(id); await refresh(); }
    catch (cause: any) { setError(cause.message || "Could not delete draft."); }
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-7"><div className="mx-auto max-w-5xl">
    <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Employer workspace</p><h1 className="mt-2 text-3xl font-semibold text-slate-900">Your job postings</h1></div><div className="flex flex-wrap items-center gap-2"><MessagesNavLink href="/employer/messages" /><NotificationBell notificationsHref="/employer/notifications" /><Link className="primary-button" href="/employer/jobs/new">Create a job</Link></div></header>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {loading ? <div className="mt-6 h-56 animate-pulse rounded-2xl bg-slate-200"/> : jobs.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><h2 className="font-semibold text-slate-800">No jobs posted yet</h2><p className="mt-2 text-sm text-slate-500">Create a draft, then publish it when the details are ready.</p></div> : <div className="mt-6 space-y-4">{jobs.map(job => <article key={job.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><span className="text-xs font-bold uppercase text-emerald-800">{job.status}</span><h2 className="mt-1 text-lg font-semibold text-slate-900">{job.title}</h2><p className="mt-1 text-sm text-slate-500">{job.address.city} · {job.category.nameEn} · {job._count.applications} applications</p></div><Link href={`/employer/jobs/${job.id}/edit`} className="secondary-button">Edit details</Link></div><div className="mt-4 flex flex-wrap gap-2">{(transitions[job.status] || []).map((status: string) => <button key={status} onClick={() => void transition(job.id, status)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-emerald-700 hover:text-emerald-800">{status === "PUBLISHED" && job.status === "DRAFT" ? "Publish" : status.replaceAll("_", " ")}</button>)}{job.status === "DRAFT" && <button onClick={() => void deleteDraft(job.id)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700">Delete draft</button>}</div></article>)}</div>}
  </div></main>;
}
