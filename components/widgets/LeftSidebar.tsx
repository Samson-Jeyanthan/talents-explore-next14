"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { SIDEBAR_ITEMS } from "@/constants";
import Image from "next/image";
import Link from "next/link";
import { useUserContext } from "@/context/AuthProvider";
import { cn } from "@/lib/utils";
import { UploadDrawer } from "../modals";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const NAV_GROUPS = [
  { label: "Discover", items: ["Home", "Share Feed", "Explore"] },
  { label: "Connect", items: ["Upload", "Chat", "Collaboration"] },
  { label: "Manage", items: ["Saved Collection", "Profile", "Settings"] },
  { label: "Company", items: ["Build an App"] },
] as const;

const LeftSidebar = () => {
  const { user } = useUserContext();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const visibleItems = SIDEBAR_ITEMS.filter(
    (item) => item.name !== "Collaboration" || user.isTalent === true,
  );
  const profileHref =
    user.currentUserId && user.username
      ? `/profile/${encodeURIComponent(user.username)}/${user.currentUserId}`
      : "/profile";

  return (
    <>
      <aside className="sticky top-0 flex h-dvh w-60 shrink-0 flex-col border-r border-dark-400 bg-dark-100 max-lg:w-[72px] max-sm:hidden">
        <Link
          href="/home"
          aria-label="Talents Explore home"
          className="flex h-16 shrink-0 items-center border-b border-dark-400 px-5 focus-visible:outline-primary-500 max-lg:justify-center max-lg:px-0"
        >
          <Image
            src="/assets/images/te-logo-expanded-light.png"
            alt=""
            width={200}
            height={30}
            className="hidden h-auto w-40 object-contain lg:dark:block"
          />
          <Image
            src="/assets/images/te-logo-expanded-dark.png"
            alt=""
            width={200}
            height={60}
            className="hidden h-auto w-40 object-contain lg:block lg:dark:hidden"
          />
          <span
            aria-hidden="true"
            className="hidden size-9 place-items-center rounded-lg bg-dark-300 text-xs font-bold text-light-900 max-lg:grid"
          >
            TE
          </span>
        </Link>
        <nav
          aria-label="Main navigation"
          className="min-h-0 flex-1 overflow-y-auto p-3"
        >
          <div className="space-y-5">
            {NAV_GROUPS.map((group) => {
              const groupItems = group.items
                .map((name) => visibleItems.find((item) => item.name === name))
                .filter(
                  (item): item is (typeof visibleItems)[number] => !!item,
                );
              if (!groupItems.length) return null;
              return (
                <section key={group.label} aria-label={group.label}>
                  <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-light-500 max-lg:hidden">
                    {group.label}
                  </p>
                  <ul className="space-y-1">
                    {groupItems.map((item) => {
                      const href =
                        item.name === "Profile" &&
                        user.currentUserId &&
                        user.username
                          ? `/profile/${encodeURIComponent(user.username)}/${user.currentUserId}`
                          : item.path;
                      const isActive = item.isLink
                        ? pathname === item.path ||
                          pathname.startsWith(`${item.path}/`)
                        : pathname === "/create-post" || pathname === "/share";
                      const rowClass = cn(
                        "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:outline-primary-500 max-lg:justify-center max-lg:px-0",
                        isActive
                          ? "bg-dark-300 fill-light-900 font-semibold text-light-900"
                          : "fill-light-600 text-light-700 hover:bg-dark-250 hover:fill-light-900 hover:text-light-900",
                      );
                      const content = (
                        <>
                          <span
                            aria-hidden="true"
                            className="grid size-5 shrink-0 place-items-center"
                          >
                            <item.icon width="18px" height="18px" />
                          </span>
                          <span className="truncate max-lg:hidden">
                            {item.name}
                          </span>
                        </>
                      );
                      return (
                        <li key={item.name}>
                          {item.isLink ? (
                            <Link
                              href={href}
                              aria-current={isActive ? "page" : undefined}
                              aria-label={item.name}
                              title={item.name}
                              className={rowClass}
                            >
                              {content}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              aria-label={item.name}
                              title={item.name}
                              className={rowClass}
                              onClick={() => setDrawerOpen(true)}
                            >
                              {content}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </nav>
        <Link
          href={profileHref}
          className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-dark-400 bg-dark-200 p-2.5 transition-colors hover:border-dark-300 hover:bg-dark-250 max-lg:mx-2 max-lg:justify-center max-lg:p-2"
        >
          <Avatar className="size-8 shrink-0">
            <AvatarImage src={user.imageUrl || ""} className="object-cover" />
            <AvatarFallback className="bg-dark-300 text-xs text-light-900">
              {user.firstName?.[0] || "U"}
              {user.lastName?.[0] || ""}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 max-lg:hidden">
            <span className="block truncate text-xs font-semibold text-light-900">
              {user.firstName || user.username || "Your profile"}
            </span>
            <span className="mt-0.5 block text-[11px] text-light-500">
              View profile
            </span>
          </span>
        </Link>
      </aside>

      <UploadDrawer open={drawerOpen} setOpen={setDrawerOpen} />
    </>
  );
};

export default LeftSidebar;
