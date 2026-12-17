"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MapPin, Wallet } from "lucide-react";
import { ApiClient } from "@/lib/api";

export function LiveJobPreview() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    ApiClient.listJobs({ page: 1, limit: 3 })
      .then(result => setJobs(result.items))
      .catch((cause: any) => setError(cause.message || "Live jobs could not be loaded."))
      .finally(() => setLoading(false));
  }, []);
  return <section className="section-pad bg-slate-50">
    <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="section-eyebrow">Live marketplace</p><h2 className="section-title">Jobs published by employers</h2><p className="section-copy">These postings come from the LabourLens job marketplace.</p></div><Link href="/jobs" className="secondary-button">Browse all jobs →</Link></div>
      {error && <p role="status" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{error}</p>}
      {loading ? <div className="mt-6 grid gap-4 md:grid-cols-3">{[1, 2, 3].map(value => <div key={value} className="h-44 animate-pulse rounded-2xl bg-slate-200" />)}</div>
        : jobs.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">No published jobs yet. Employers can create the first listing from their dashboard.</div>
        : <div className="mt-6 grid gap-4 md:grid-cols-3">{jobs.map(job => <article key={job.id} className="job-card bg-white"><p className="text-xs font-semibold text-emerald-800">{job.category.nameEn}</p><h3 className="mt-2 font-semibold text-slate-900"><Link href={`/jobs/${job.id}`}>{job.title}</Link></h3><p className="mt-1 text-xs text-slate-500">{job.employerProfile.displayName}</p><div className="mt-4 space-y-2 text-xs text-slate-600"><span className="job-detail"><MapPin className="h-3.5 w-3.5"/>{job.address.locality}, {job.address.city}</span><span className="job-detail"><Wallet className="h-3.5 w-3.5"/>PKR {job.payMinMinor.toLocaleString()}–{job.payMaxMinor.toLocaleString()} · {job.payPeriod.toLowerCase()}</span></div><Link className="mt-4 inline-block text-xs font-semibold text-emerald-800" href={`/jobs/${job.id}`}>View job →</Link></article>)}</div>}
    </div>
  </section>;
}
