"use client";

import Link from "next/link";
import { MessageIcon } from "@/public/assets/svgs";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

function ChatNavButton({
  accountId,
  unreadCount,
}: {
  accountId: string;
  unreadCount: number;
}) {
  const pathname = usePathname();
  const [count, setCount] = useState(unreadCount);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (
        pending ||
        controller.signal.aborted ||
        document.visibilityState === "hidden"
      )
        return;
      pending = true;
      try {
        const response = await fetch(
          `/api/chat/unread?${new URLSearchParams({ viewerId: accountId })}`,
          {
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (data.viewerId !== accountId || response.status === 401) {
          setCount(0);
          return;
        }
        if (response.ok && Number.isFinite(data.counts?.oneToOne))
          setCount(Math.max(0, data.counts.oneToOne));
      } catch {
        // Keep the last confirmed count during temporary connection failures.
      } finally {
        pending = false;
      }
    };
    refresh();
    const interval = window.setInterval(
      refresh,
      pathname.startsWith("/chat/") ? 3000 : 15000,
    );
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [accountId, pathname]);

  return (
    <Link
      href="/chat"
      aria-label={count > 0 ? `Messages, ${count} unread` : "Messages"}
      className="flex-center relative z-[110] size-9 cursor-pointer rounded-full bg-dark-300 fill-light-600 hover:bg-dark-400 hover:fill-light-900"
    >
      <MessageIcon height="18px" width="18px" />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary-500 px-1 text-[10px] font-semibold text-light-900">
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export default ChatNavButton;
