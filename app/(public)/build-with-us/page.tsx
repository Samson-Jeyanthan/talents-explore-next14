import type { Metadata } from "next";
import { ArrowUpRight, Lightbulb, Sparkles, Wallet } from "lucide-react";
import AppBuildInquiryForm from "@/components/forms/AppBuildInquiryForm";
import { APP_BUILD_EMAIL, APP_BUILD_MAILTO } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Build an App Like Talents Explore | Contact Us",
  description:
    "Share your app idea and expected budget with the Talents Explore team.",
};

const steps = [
  { icon: Lightbulb, title: "Share your vision", text: "Tell us what you want to build and who it is for." },
  { icon: Wallet, title: "Set your budget", text: "Give us a range so we can shape a practical plan." },
  { icon: Sparkles, title: "Build together", text: "We will discuss the right features and next steps with you." },
];

export default function BuildWithUsPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <section className="relative isolate overflow-hidden rounded-[2rem] bg-[#10162b] px-6 py-12 text-white shadow-2xl shadow-black/10 sm:px-10 lg:px-14 lg:py-20">
        <div aria-hidden="true" className="absolute -right-20 -top-36 -z-10 size-80 rounded-full bg-[#e33b68]/30 blur-[90px] sm:size-[32rem]" />
        <div aria-hidden="true" className="absolute -bottom-48 left-1/4 -z-10 size-96 rounded-full bg-[#6959d6]/25 blur-[100px]" />
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-white/90"><Sparkles aria-hidden="true" className="size-4 text-[#ffb768]" /> FROM IDEA TO APP</p>
            <h1 className="mt-7 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.7rem]">The next great app could be <span className="bg-gradient-to-r from-[#ffb768] via-[#ff7394] to-[#c9a5ff] bg-clip-text text-transparent">your idea.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-white/70 sm:text-lg">Inspired by Talents Explore? Tell us what you want to create. We can help turn your idea into a real app, with a plan shaped around your budget.</p>
            <div className="mt-9 flex flex-wrap gap-4">
              <a href="#start-your-project" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#10162b] transition hover:-translate-y-0.5 hover:bg-[#fff0e9]">Start your project <ArrowUpRight aria-hidden="true" className="size-4" /></a>
              <a href={APP_BUILD_MAILTO} className="inline-flex items-center rounded-full border border-white/25 px-6 py-3.5 text-sm font-medium transition hover:bg-white/10">Email us directly</a>
            </div>
          </div>
          <div aria-hidden="true" className="mx-auto w-full max-w-[25rem] -rotate-3 rounded-[2rem] border border-white/20 bg-white/10 p-3 shadow-2xl shadow-black/25 backdrop-blur-sm lg:rotate-[4deg]">
            <div className="rounded-[1.4rem] bg-[#f8f7fc] p-6 text-[#10162b]">
              <div className="flex items-center justify-between"><span className="text-xs font-bold tracking-[0.2em]">YOUR NEXT APP</span><span className="rounded-xl bg-[#fce7ee] p-2 text-[#d73560]"><Sparkles className="size-5" /></span></div>
              <div className="mt-8 h-32 rounded-2xl bg-gradient-to-br from-[#382a80] via-[#8053c7] to-[#f17a92] p-5 text-white"><span className="text-xs text-white/75">The starting point</span><p className="mt-2 text-2xl font-semibold">Your idea here ↗</p></div>
              <div className="mt-5 grid grid-cols-3 gap-2">{["Your vision", "Your users", "Your budget"].map((label) => <span key={label} className="rounded-xl bg-white px-2 py-4 text-center text-[10px] font-semibold shadow-sm sm:text-xs">{label}</span>)}</div>
              <div className="mt-5 rounded-xl bg-[#e8f7ee] px-4 py-3 text-xs font-semibold text-[#237649]">Made to fit your plan ↗</div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 py-12 sm:grid-cols-3 sm:py-16" aria-label="How it works">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <div key={title} className="rounded-3xl border border-dark-400 bg-dark-250 p-6 shadow-sm">
            <div className="flex items-center justify-between"><span className="rounded-2xl bg-primary-500/10 p-3 text-primary-500"><Icon aria-hidden="true" className="size-5" /></span><span className="text-sm font-semibold text-light-500">0{index + 1}</span></div>
            <h2 className="mt-6 text-lg font-semibold text-light-900">{title}</h2><p className="mt-2 text-sm leading-6 text-light-700">{text}</p>
          </div>
        ))}
      </section>

      <section id="start-your-project" className="mb-14 scroll-mt-24 overflow-hidden rounded-[2rem] border border-dark-400 bg-dark-250 shadow-xl shadow-black/5">
        <div className="grid lg:grid-cols-[0.75fr_1.25fr]">
          <div className="bg-[#192039] p-7 text-white sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ffb768]">Let&apos;s talk</p>
            <h2 className="mt-5 text-3xl font-semibold leading-tight sm:text-4xl">Tell us what you&apos;re imagining.</h2>
            <p className="mt-5 text-sm leading-7 text-white/70">Share your idea and expected budget. We&apos;ll explore a way to build it at a cost that makes sense for you.</p>
            <div className="mt-10 rounded-2xl border border-white/15 bg-white/5 p-5"><p className="text-sm font-semibold">Professional work. Fair pricing.</p><p className="mt-2 text-xs leading-6 text-white/65">Our aim is to offer a lower cost than typical market rates, tailored to your project scope.</p></div>
          </div>
          <div className="p-7 sm:p-10"><h3 className="text-xl font-semibold text-light-900">Start with the essentials</h3><p className="mb-7 mt-2 text-sm leading-6 text-light-700">Send us your idea directly. We&apos;ll get back to you by email.</p><AppBuildInquiryForm /></div>
        </div>
      </section>
      <p className="pb-8 text-center text-sm text-light-600">Prefer a simple message? Email <a className="font-semibold text-light-900 underline underline-offset-4" href={`mailto:${APP_BUILD_EMAIL}`}>{APP_BUILD_EMAIL}</a></p>
    </div>
  );
}
