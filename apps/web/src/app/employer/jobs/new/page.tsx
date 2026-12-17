"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClient } from "@/lib/api";

const initial = {
  title: "", categoryId: "", description: "", engagementType: "DAILY", payPeriod: "DAILY",
  payMinMinor: "", payMaxMinor: "", addressId: "", requiredWorkersCount: "1", startDateOptional: "",
  durationDescription: "", workSchedule: [] as string[], qualificationsText: "", benefitsText: "",
  requirementsText: "", liveInPreference: "EITHER", requiredExperienceMonths: "0",
};

export default function NewJobPage() {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [categories, setCategories] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    Promise.all([ApiClient.getCategories(), ApiClient.request("/profile/me")]).then(([cats, profile]) => {
      setCategories(cats); setAddresses(profile.address ? [profile.address] : []);
      if (profile.address) setForm(current => ({ ...current, addressId: profile.address.id }));
    }).catch((cause: any) => setError(cause.message || "Unable to load job form data."));
  }, []);
  useEffect(() => {
    if (!form.categoryId) { setSkills([]); setSelectedSkills([]); return; }
    ApiClient.getSkills(form.categoryId).then(setSkills).catch((cause: any) => setError(cause.message || "Unable to load skills."));
  }, [form.categoryId]);
  const set = (name: string, value: any) => setForm(current => ({ ...current, [name]: value }));
  const submit = async (event: React.FormEvent, publish: boolean) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const job = await ApiClient.createJob({
        title: form.title, categoryId: form.categoryId, description: form.description,
        engagementType: form.engagementType, payPeriod: form.payPeriod,
        payMinMinor: Number(form.payMinMinor), payMaxMinor: Number(form.payMaxMinor),
        addressId: form.addressId, requiredWorkersCount: Number(form.requiredWorkersCount),
        requiredExperienceMonths: Number(form.requiredExperienceMonths),
        startDateOptional: form.startDateOptional || undefined,
        durationDescription: form.durationDescription || undefined, workSchedule: form.workSchedule,
        qualifications: form.qualificationsText.split("\n").map(value => value.trim()).filter(Boolean),
        benefits: form.benefitsText.split("\n").map(value => value.trim()).filter(Boolean),
        requirementsText: form.requirementsText || undefined, liveInPreference: form.liveInPreference,
        requirements: [
          ...selectedSkills.map(skillId => ({
            skillId,
            description: skills.find(skill => skill.id === skillId)?.nameEn || "Required skill",
            isMandatory: true,
          })),
        ],
      });
      if (publish) await ApiClient.transitionJob(job.id, "PUBLISHED");
      router.push("/employer/jobs");
    } catch (cause: any) { setError(cause.message || "Could not save this job."); }
    finally { setSaving(false); }
  };
  const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-7"><div className="mx-auto max-w-3xl"><Link href="/employer/jobs" className="text-sm text-slate-600">← Your jobs</Link><h1 className="mt-3 text-3xl font-semibold text-slate-900">Create a job</h1><p className="mt-2 text-sm text-slate-500">Save a draft to finish later, or publish it to make it visible in job search.</p>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <form onSubmit={event => void submit(event, false)} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job title"><input required minLength={3} maxLength={200} value={form.title} onChange={e => set("title", e.target.value)} /></Field>
        <Field label="Category"><select required value={form.categoryId} onChange={e => set("categoryId", e.target.value)}><option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.nameEn}</option>)}</select></Field>
      </div>
      <Field label="Description"><textarea required minLength={20} rows={5} value={form.description} onChange={e => set("description", e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Compensation type"><select value={form.engagementType} onChange={e => { set("engagementType", e.target.value); set("payPeriod", e.target.value === "PROJECT" ? "LUMP_SUM" : e.target.value); }}><option value="HOURLY">Hourly</option><option value="DAILY">Daily</option><option value="PROJECT">Project</option></select></Field>
        <Field label="Pay period"><select value={form.payPeriod} onChange={e => set("payPeriod", e.target.value)}>{["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "LUMP_SUM"].map(period => <option key={period} value={period}>{period.replace("_", " ")}</option>)}</select></Field>
        <Field label="Minimum budget (PKR)"><input type="number" min="0" required value={form.payMinMinor} onChange={e => set("payMinMinor", e.target.value)} /></Field>
        <Field label="Maximum budget (PKR)"><input type="number" min="0" required value={form.payMaxMinor} onChange={e => set("payMaxMinor", e.target.value)} /></Field>
        <Field label="Work location"><select required value={form.addressId} onChange={e => set("addressId", e.target.value)}><option value="">Choose a saved address</option>{addresses.map(address => <option key={address.id} value={address.id}>{address.locality}, {address.city}</option>)}</select>{addresses.length === 0 && <small className="mt-1 block text-amber-700">Add a city and area in your profile first.</small>}</Field>
        <Field label="Number of workers"><input type="number" min="1" max="500" value={form.requiredWorkersCount} onChange={e => set("requiredWorkersCount", e.target.value)} /></Field>
        <Field label="Required experience (months)"><input type="number" min="0" max="600" value={form.requiredExperienceMonths} onChange={e => set("requiredExperienceMonths", e.target.value)} /></Field>
        <Field label="Start date (optional)"><input type="date" value={form.startDateOptional} onChange={e => set("startDateOptional", e.target.value)} /></Field>
        <Field label="Duration"><input maxLength={120} placeholder="e.g. 2 weeks, ongoing" value={form.durationDescription} onChange={e => set("durationDescription", e.target.value)} /></Field>
        <Field label="Living arrangement"><select value={form.liveInPreference} onChange={e => set("liveInPreference", e.target.value)}><option value="EITHER">Not specified</option><option value="LIVE_IN">Live-in</option><option value="LIVE_OUT">Live-out</option></select></Field>
      </div>
      <fieldset><legend className="mb-2 text-sm font-medium text-slate-700">Work schedule</legend><div className="flex flex-wrap gap-3">{days.map(day => <label key={day} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={form.workSchedule.includes(day)} onChange={e => set("workSchedule", e.target.checked ? [...form.workSchedule, day] : form.workSchedule.filter(value => value !== day))}/>{day}</label>)}</div></fieldset>
      <Field label="Required skills"><div className="flex flex-wrap gap-2">{skills.map(skill => <label key={skill.id} className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-2 text-xs"><input type="checkbox" checked={selectedSkills.includes(skill.id)} onChange={e => setSelectedSkills(current => e.target.checked ? [...current, skill.id] : current.filter(id => id !== skill.id))}/>{skill.nameEn}</label>)}</div>{!skills.length && form.categoryId && <small className="text-slate-500">No skills are listed for this category.</small>}</Field>
      <Field label="Qualifications (optional, one per line)"><textarea rows={2} value={form.qualificationsText} onChange={e => set("qualificationsText", e.target.value)} /></Field>
      <Field label="Benefits (optional, one per line)"><textarea rows={2} value={form.benefitsText} onChange={e => set("benefitsText", e.target.value)} /></Field>
      <Field label="Other requirements"><textarea rows={3} maxLength={5000} value={form.requirementsText} onChange={e => set("requirementsText", e.target.value)} /></Field>
      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5"><button type="submit" disabled={saving} className="secondary-button disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button><button type="button" disabled={saving} onClick={event => void submit(event as any, true)} className="primary-button disabled:opacity-50">{saving ? "Publishing…" : "Publish job"}</button></div>
    </form></div></main>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<div className="mt-1 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-slate-200 [&_input]:px-3 [&_input]:py-2.5 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-slate-200 [&_select]:bg-white [&_select]:px-3 [&_select]:py-2.5 [&_textarea]:w-full [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-slate-200 [&_textarea]:px-3 [&_textarea]:py-2.5">{children}</div></label>;
}
