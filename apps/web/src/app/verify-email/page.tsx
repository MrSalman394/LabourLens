"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { CheckCircle2, AlertCircle, Loader2, MailCheck } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const verify = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "Email verification failed");
      setMessage(body.message || "Email address verified successfully.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Email verification failed");
    } finally {
      setLoading(false);
    }
  };

  return <main className="flex min-h-screen items-center justify-center bg-[#f8faf8] px-4 py-12">
    <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
      <div className="mb-8 flex items-center justify-between"><Link href="/" aria-label="LabourLens Home"><BrandMark /></Link><ThemeToggle /></div>
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"><MailCheck className="h-4 w-4" /> Email verification</span>
      <h1 className="mt-4 text-2xl font-bold text-slate-900">Verify your email address</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Use the secure, time-limited link sent for your LabourLens account.</p>
      {error && <p role="alert" className="mt-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}
      {message && <p role="status" className="mt-4 flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" />{message}</p>}
      {!message && <button disabled={!token || loading} onClick={verify} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white disabled:opacity-50">
        {loading ? <><Loader2 className="h-4 w-4 animate-spin" />Verifying…</> : "Verify email address"}
      </button>}
      <Link href="/login" className="mt-5 block text-center text-sm font-semibold text-emerald-800">Return to sign in</Link>
    </section>
  </main>;
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<main className="grid min-h-screen place-items-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-800" /></main>}><VerifyEmailContent /></Suspense>;
}
