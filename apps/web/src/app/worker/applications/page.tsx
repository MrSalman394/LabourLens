"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { ApiClient } from "@/lib/api";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { MessagesNavLink } from "@/components/messaging/messages-nav-link";

const statusNames: Record<string, string> = {
  APPLIED: "Submitted", VIEWED: "Under review", SHORTLISTED: "Shortlisted",
  INTERVIEW_SCHEDULED: "Meeting requested", ACCEPTED: "Offer awaiting your response",
  HIRED: "Hired", REJECTED: "Rejected", WITHDRAWN: "Withdrawn",
};
const canWithdraw = ["APPLIED", "VIEWED", "SHORTLISTED", "INTERVIEW_SCHEDULED"];

export default function ApplicationsPage() {
  const router = useRouter();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [messagingAppId, setMessagingAppId] = useState<string | null>(null);
  const refresh = async () => {
    try { setApplications(await ApiClient.getMyApplications()); }
    catch (cause: any) { setError(cause.message || "Sign in as a worker to view applications."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  const withdraw = async (id: string) => {
    if (!window.confirm("Withdraw this application?")) return;
    try { await ApiClient.withdrawApplication(id); await refresh(); }
    catch (cause: any) { setError(cause.message || "Could not withdraw application."); }
  };
  const respond = async (hireId: string, status: "ACCEPTED" | "REJECTED") => {
    try { await ApiClient.respondToHire(hireId, status); await refresh(); }
    catch (cause: any) { setError(cause.message || "Could not respond to the hiring proposal."); }
  };
  const openConversation = async (applicationId: string) => {
    setMessagingAppId(applicationId);
    setError("");
    try {
      const res = await ApiClient.createOrGetConversation({ jobApplicationId: applicationId });
      router.push(`/worker/messages?conversationId=${res.conversation.id}`);
    } catch (cause: any) {
      setError(cause.message || "Could not open conversation with employer.");
    } finally {
      setMessagingAppId(null);
    }
  };
  return <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-7"><div className="mx-auto max-w-4xl"><div className="flex flex-wrap items-center justify-between gap-3"><Link href="/jobs" className="text-sm text-slate-600">← Browse jobs</Link><div className="flex items-center gap-2"><MessagesNavLink href="/worker/messages" /><NotificationBell notificationsHref="/worker/notifications" /></div></div><h1 className="mt-3 text-3xl font-semibold text-slate-900">My applications</h1><p className="mt-2 text-sm text-slate-500">Follow each application and respond to hiring proposals.</p>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
    {loading ? <div className="mt-6 h-48 animate-pulse rounded-2xl bg-slate-200"/> : applications.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center"><p className="text-slate-700">You have not applied to any jobs.</p><Link href="/jobs" className="mt-3 inline-block font-semibold text-emerald-800">Browse published jobs</Link></div>
    : <div className="mt-6 space-y-4">{applications.map(application => <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase text-emerald-800">{statusNames[application.status] || application.status}</p><h2 className="mt-1 text-lg font-semibold text-slate-900"><Link href={`/jobs/${application.jobPosting.id}`}>{application.jobPosting.title}</Link></h2><p className="mt-1 text-sm text-slate-500">{application.jobPosting.employerProfile.displayName} · {application.jobPosting.address.city}</p></div><div className="flex flex-wrap items-center gap-2"><button type="button" disabled={messagingAppId === application.id} onClick={() => void openConversation(application.id)} className="secondary-button inline-flex items-center gap-1.5 text-xs"><MessageSquare className="h-3.5 w-3.5" />{messagingAppId === application.id ? "Opening..." : "Message employer"}</button><Link href={`/worker/applications/${application.id}`} className="secondary-button">Details & history</Link></div></div>
      {application.status === "ACCEPTED" && application.hire?.status === "PENDING_WORKER_CONFIRMATION" && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-950">Hiring proposal · PKR {application.hire.agreedPayMinor.toLocaleString()} / {application.hire.agreedPayPeriod.toLowerCase()}</p><p className="mt-1 text-xs text-amber-900">Start date: {new Date(application.hire.startDate).toLocaleDateString()}</p><div className="mt-3 flex gap-2"><button onClick={() => void respond(application.hire.id, "ACCEPTED")} className="primary-button">Confirm hiring</button><button onClick={() => void respond(application.hire.id, "REJECTED")} className="secondary-button">Decline proposal</button></div></div>}
      {canWithdraw.includes(application.status) && <button onClick={() => void withdraw(application.id)} className="mt-4 text-xs font-semibold text-rose-700">Withdraw application</button>}
    </article>)}</div>}</div></main>;
}
