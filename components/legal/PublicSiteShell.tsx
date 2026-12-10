"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import Theme from "@/components/options/Theme";
import { PUBLIC_SITE_LINKS } from "@/lib/legal-links";

export default function PublicSiteShell({ children }: { children: ReactNode }) {
  const isBuildPage = usePathname() === "/build-with-us";
  const router = useRouter();

  return (
    <div className="flex min-h-screen flex-col bg-dark-200 text-light-900">
      <a href="#public-content" className="sr-only focus:not-sr-only focus:p-3">
        Skip to content
      </a>
      <header className={isBuildPage ? "sticky top-0 z-50 border-b border-dark-400 bg-dark-200/90 backdrop-blur-xl" : "border-b border-dark-400"}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          {isBuildPage ? (
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
              <button
                type="button"
                onClick={() => window.history.length > 1 ? router.back() : router.push("/")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dark-400 px-3 py-2 text-sm font-medium text-light-900 transition hover:bg-dark-300"
                aria-label="Go back"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">Back</span>
              </button>
              <Link href="/" className="flex min-w-0 items-center gap-3 text-light-900" aria-label="Talents Explore home">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#10162b] text-sm font-bold tracking-tight text-white shadow-md shadow-black/10">TE</span>
                <span className="hidden flex-col sm:flex"><span className="text-sm font-bold tracking-tight sm:text-base">Talents Explore</span><span className="text-[10px] font-medium uppercase tracking-[0.18em] text-light-600">Build with us</span></span>
              </Link>
            </div>
          ) : (
            <Link href="/" className="text-xl font-semibold">
              Talents Explore
              <span className="mt-1 block text-xs font-normal text-light-600">Information &amp; contact</span>
            </Link>
          )}
          <div className="flex items-center gap-3">
            {isBuildPage ? (
              <a href="#start-your-project" className="inline-flex items-center gap-1.5 rounded-full bg-[#10162b] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#293354] sm:px-5 sm:text-sm">Let&apos;s talk <ArrowUpRight aria-hidden="true" className="size-4" /></a>
            ) : (
              <Link href="/sign-in" className="rounded-full bg-dark-300 px-5 py-2 text-sm hover:bg-dark-400">Open web app</Link>
            )}
            <Theme />
          </div>
        </div>
        {!isBuildPage && <nav
          aria-label="Policies and account"
          className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-3 px-5 pb-5 text-sm text-light-700 sm:px-8"
        >
          {PUBLIC_SITE_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="hover:text-light-900 hover:underline"
            >
              {link.title}
            </Link>
          ))}
        </nav>}
      </header>
      <main
        id="public-content"
        className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14"
      >
        {children}
      </main>
      <footer className="border-t border-dark-400">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-5 py-6 text-xs text-light-600 sm:px-8">
          <p>Talents Explore &copy; {new Date().getFullYear()}</p>
          <div className="flex flex-wrap gap-4">
            {(isBuildPage ? PUBLIC_SITE_LINKS.filter((link) => link.href === "/terms-and-conditions" || link.href === "/privacy-policy") : PUBLIC_SITE_LINKS).map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hover:underline"
              >
                {link.title}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
