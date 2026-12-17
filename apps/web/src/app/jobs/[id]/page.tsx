"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, MapPin, Wallet, CalendarDays, Users } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ApiClient } from "@/lib/api";

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const [job, setJob] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [coverMessage, setCoverMessage] = useState("");
  const [expectedPay, setExpectedPay] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [applied, setApplied] = useState(false);
  useEffect(() => {
    ApiClient.getJob(params.id).then(setJob).catch((cause: any) => setError(cause.message || "Could not load this job.")).finally(() => setLoading(false));
  }, [params.id]);
  return <>
    <SiteHeader/>
    <main className="min-h-[70vh] bg-slate-50 px-4 py-10 sm:px-7 lg:px-10"><div className="mx-auto max-w-3xl">
      <Link href="/jobs" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600"><ArrowLeft className="h-4 w-4"/>All jobs</Link>
      {loading ? <div className="mt-5 h-96 animate-pulse rounded-2xl bg-slate-200"/> : error ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p> : job && <article className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-emerald-800">{job.category.nameEn}</p><h1 className="mt-2 text-3xl font-semibold text-slate-900">{job.title}</h1><p className="mt-2 text-sm text-slate-500">Posted by {job.employerProfile.displayName}{job.employerProfile.isVerified ? " · Verified employer" : ""}</p>
        <div className="mt-6 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2"><p className="flex items-center gap-2 text-sm text-slate-700"><MapPin className="h-4 w-4"/>{job.address.locality}, {job.address.city}</p><p className="flex items-center gap-2 text-sm text-slate-700"><Wallet className="h-4 w-4"/>PKR {job.payMinMinor.toLocaleString()}–{job.payMaxMinor.toLocaleString()} / {job.payPeriod.toLowerCase()}</p><p className="flex items-center gap-2 text-sm text-slate-700"><CalendarDays className="h-4 w-4"/>{job.workSchedule.length ? job.workSchedule.join(", ") : "Schedule to discuss"}</p><p className="flex items-center gap-2 text-sm text-slate-700"><Users className="h-4 w-4"/>{job.requiredWorkersCount} worker{job.requiredWorkersCount === 1 ? "" : "s"} · {job.engagementType.toLowerCase()}</p></div>
        <section className="mt-7"><h2 className="font-semibold text-slate-900">About the work</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">{job.description}</p></section>
        {job.requirements?.length > 0 && <section className="mt-6"><h2 className="font-semibold text-slate-900">Required skills and experience</h2><ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">{job.requirements.map((item: any) => <li key={item.id}>{item.description}{item.minimumExperienceMonths ? ` · ${item.minimumExperienceMonths} months` : ""}{item.isMandatory ? " · Required" : " · Preferred"}</li>)}</ul></section>}
        {job.qualifications?.length > 0 && <section className="mt-6"><h2 className="font-semibold text-slate-900">Qualifications</h2><p className="mt-2 text-sm text-slate-600">{job.qualifications.join(", ")}</p></section>}
        {job.requirementsText && <section className="mt-6"><h2 className="font-semibold text-slate-900">Other requirements</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{job.requirementsText}</p></section>}
        {job.benefits?.length > 0 && <section className="mt-6"><h2 className="font-semibold text-slate-900">Benefits</h2><p className="mt-2 text-sm text-slate-600">{job.benefits.join(", ")}</p></section>}
        {job.status === "PUBLISHED" && <form onSubmit={async event => {
          event.preventDefault(); setSubmitting(true); setError("");
          try {
            await ApiClient.applyToJob(job.id, { coverMessage: coverMessage.trim() || undefined, expectedPayMinor: expectedPay ? Number(expectedPay) : undefined });
            setApplied(true);
          } catch (cause: any) {
            setError(cause.message || "Could not submit your application.");
            if (cause.statusCode === 401) window.location.assign("/login");
          } finally { setSubmitting(false); }
        }} className="mt-7 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5">
          <h2 className="font-semibold text-slate-900">Interested in this job?</h2>
          {applied ? <p className="mt-2 text-sm font-medium text-emerald-800">Application submitted. <Link className="underline" href="/worker/applications">Track its status</Link></p>
            : <><label className="mt-3 block text-sm text-slate-700">Short message to the employer<textarea maxLength={1500} rows={3} value={coverMessage} onChange={e => setCoverMessage(e.target.value)} placeholder="Briefly introduce yourself and your relevant experience." className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3" /></label>
            <label className="mt-3 block text-sm text-slate-700">Expected compensation (optional, PKR)<input type="number" min="0" value={expectedPay} onChange={e => setExpectedPay(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3" /></label>
            <button disabled={submitting} className="primary-button mt-4 disabled:opacity-50">{submitting ? "Submitting…" : "Submit application"}</button></>}
        </form>}
        <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">Use care when meeting someone you do not know. Never share passwords or verification codes, and agree on the work details before starting.</div>
      </article>}
    </div></main><SiteFooter/>
  </>;
}
