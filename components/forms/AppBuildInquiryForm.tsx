"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, Mail } from "lucide-react";

const fieldClass =
  "mt-2 w-full rounded-2xl border border-dark-400 bg-dark-200 px-4 py-3.5 text-sm text-light-900 outline-none transition placeholder:text-light-500 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20";

export default function AppBuildInquiryForm() {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = String(fields.get("name") || "").trim();
    const email = String(fields.get("email") || "").trim();
    const idea = String(fields.get("idea") || "").trim();
    const budget = String(fields.get("budget") || "").trim();
    if (!name || !email || !idea || !budget) return;

    setPending(true);
    setStatus("");
    try {
      const response = await fetch("/api/app-inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, idea, budget, website: String(fields.get("website") || "") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "We couldn't send your inquiry.");
      form.reset();
      setStatus("Your inquiry was sent. We'll be in touch by email.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "We couldn't send your inquiry. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-2">
      <input className="hidden" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label className="block text-sm font-medium text-light-900">
        Your name <span className="text-primary-500">*</span>
        <input className={fieldClass} name="name" type="text" autoComplete="name" placeholder="Your name" maxLength={80} required />
      </label>
      <label className="block text-sm font-medium text-light-900">
        Email address <span className="text-primary-500">*</span>
        <input className={fieldClass} name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={120} required />
      </label>
      <label className="block text-sm font-medium text-light-900 sm:col-span-2">
        Tell us about your app idea <span className="text-primary-500">*</span>
        <textarea className={`${fieldClass} min-h-36 resize-y`} name="idea" placeholder="What would your app do? Who is it for? What features matter most?" maxLength={1200} required />
      </label>
      <label className="block text-sm font-medium text-light-900 sm:col-span-2">
        Your expected budget <span className="text-primary-500">*</span>
        <input className={fieldClass} name="budget" type="text" placeholder="For example, $3,000 USD or your preferred range" maxLength={80} required />
        <span className="mt-2 block text-xs font-normal text-light-600">An estimate is fine. We can discuss scope and cost together.</span>
      </label>
      <div className="flex flex-col gap-4 pt-1 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
        <button type="submit" disabled={pending} className="inline-flex items-center justify-center gap-2 rounded-full bg-primary-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-primary-500/20 transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:cursor-wait disabled:opacity-60">
          {pending ? "Sending..." : "Send my inquiry"} <ArrowUpRight aria-hidden="true" className="size-4" />
        </button>
        <p className="flex items-center gap-2 text-xs text-light-600"><Mail aria-hidden="true" className="size-4 shrink-0" />Sent directly to the Talents Explore team.</p>
      </div>
      {status && <p role="status" aria-live="polite" className="text-sm text-light-900 sm:col-span-2">{status}</p>}
    </form>
  );
}
