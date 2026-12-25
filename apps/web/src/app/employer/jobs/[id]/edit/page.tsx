"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiClient } from "@/lib/api";

export default function EditJobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    Promise.all([ApiClient.getEmployerJob(id), ApiClient.getCategories(), ApiClient.request("/profile/me")])
      .then(([posting, categoryList, profile]) => {
        setJob({
          ...posting,
          payMinMinor: String(posting.payMinMinor),
          payMaxMinor: String(posting.payMaxMinor),
          startDateOptional: posting.startDateOptional?.slice(0, 10) || "",
          qualificationsText: (posting.qualifications || []).join("\n"),
          benefitsText: (posting.benefits || []).join("\n"),
        });
        setSelectedSkills((posting.requirements || []).map((item: any) => item.skillId).filter(Boolean));
        setCategories(categoryList);
        setAddresses(profile.address ? [profile.address] : []);
      }).catch((cause: any) => setError(cause.message || "Could not load this job for editing."));
  }, [id]);
  useEffect(() => {
    if (!job?.categoryId) return;
    ApiClient.getSkills(job.categoryId).then(setSkills).catch((cause: any) => setError(cause.message || "Could not load category skills."));
  }, [job?.categoryId]);
  if (!job) return <main className="min-h-screen bg-slate-50 p-8">{error || "Loading job…"}</main>;
  const set = (key: string, value: any) => setJob((current: any) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await ApiClient.updateJob(id, {
        title: job.title, categoryId: job.categoryId, description: job.description,
        engagementType: job.engagementType, payPeriod: job.payPeriod,
        payMinMinor: Number(job.payMinMinor), payMaxMinor: Number(job.payMaxMinor),
        addressId: job.addressId, requiredWorkersCount: Number(job.requiredWorkersCount),
        requiredExperienceMonths: Number(job.requiredExperienceMonths || 0),
        startDateOptional: job.startDateOptional || undefined,
        durationDescription: job.durationDescription || undefined,
        workSchedule: job.workSchedule || [], qualifications: job.qualificationsText.split("\n").map((v: string) => v.trim()).filter(Boolean),
        benefits: job.benefitsText.split("\n").map((v: string) => v.trim()).filter(Boolean),
        requirementsText: job.requirementsText || undefined, liveInPreference: job.liveInPreference || "EITHER",
        requirements: selectedSkills.map(skillId => ({ skillId, description: skills.find(skill => skill.id === skillId)?.nameEn || "Required skill", isMandatory: true })),
      });
      router.push("/employer/jobs");
    } catch (cause: any) { setError(cause.message || "Could not update this job."); }
    finally { setSaving(false); }
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-7"><div className="mx-auto max-w-3xl"><Link href="/employer/jobs" className="text-sm text-slate-600">← Your jobs</Link><h1 className="mt-3 text-3xl font-semibold text-slate-900">Edit job</h1>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <label className="block text-sm">Title<input required minLength={3} value={job.title} onChange={e => set("title", e.target.value)} className="form-control" /></label>
      <label className="block text-sm">Category<select required value={job.categoryId} onChange={e => set("categoryId", e.target.value)} className="form-control">{categories.map(category => <option key={category.id} value={category.id}>{category.nameEn}</option>)}</select></label>
      <label className="block text-sm">Description<textarea required minLength={20} rows={5} value={job.description} onChange={e => set("description", e.target.value)} className="form-control" /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">Work type<select value={job.engagementType} onChange={e => set("engagementType", e.target.value)} className="form-control">{["HOURLY", "DAILY", "PROJECT"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="text-sm">Pay period<select value={job.payPeriod} onChange={e => set("payPeriod", e.target.value)} className="form-control">{["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "LUMP_SUM"].map(value => <option key={value}>{value}</option>)}</select></label>
        <label className="text-sm">Min budget<input type="number" min="0" required value={job.payMinMinor} onChange={e => set("payMinMinor", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Max budget<input type="number" min="0" required value={job.payMaxMinor} onChange={e => set("payMaxMinor", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Address<select required value={job.addressId} onChange={e => set("addressId", e.target.value)} className="form-control">{addresses.map(address => <option key={address.id} value={address.id}>{address.locality}, {address.city}</option>)}</select></label>
        <label className="text-sm">Workers needed<input type="number" min="1" max="500" value={job.requiredWorkersCount} onChange={e => set("requiredWorkersCount", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Required experience (months)<input type="number" min="0" max="600" value={job.requiredExperienceMonths} onChange={e => set("requiredExperienceMonths", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Start date<input type="date" value={job.startDateOptional} onChange={e => set("startDateOptional", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Duration<input value={job.durationDescription || ""} onChange={e => set("durationDescription", e.target.value)} className="form-control" /></label>
        <label className="text-sm">Live-in preference<select value={job.liveInPreference || "EITHER"} onChange={e => set("liveInPreference", e.target.value)} className="form-control"><option value="EITHER">Either</option><option value="LIVE_IN">Live-in</option><option value="LIVE_OUT">Live-out</option></select></label>
      </div>
      <div><p className="text-sm">Required skills</p><div className="mt-2 flex flex-wrap gap-2">{skills.map(skill => <label key={skill.id} className="rounded-full border px-3 py-2 text-xs"><input type="checkbox" checked={selectedSkills.includes(skill.id)} onChange={e => setSelectedSkills(values => e.target.checked ? [...values, skill.id] : values.filter(value => value !== skill.id))}/> {skill.nameEn}</label>)}</div></div>
      <label className="block text-sm">Schedule (comma-separated days)<input value={(job.workSchedule || []).join(", ")} onChange={e => set("workSchedule", e.target.value.split(",").map((v: string) => v.trim()).filter(Boolean))} className="form-control" /></label>
      <label className="block text-sm">Qualifications (one per line)<textarea value={job.qualificationsText} onChange={e => set("qualificationsText", e.target.value)} className="form-control" /></label>
      <label className="block text-sm">Benefits (one per line)<textarea value={job.benefitsText} onChange={e => set("benefitsText", e.target.value)} className="form-control" /></label>
      <label className="block text-sm">Additional requirements<textarea value={job.requirementsText || ""} onChange={e => set("requirementsText", e.target.value)} className="form-control" /></label>
      <button disabled={saving} className="primary-button disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button>
    </form></div></main>;
}
