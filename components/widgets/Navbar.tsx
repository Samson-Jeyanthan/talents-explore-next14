import NotificationSheet from "./NotificationSheet";
import ChatNavButton from "./ChatNavButton";
import Theme from "../options/Theme";
import { UserTagAndSearch } from "../inputs";
import { getAllNotificationsAction } from "@/actions/notification.action";
import { getChatUnreadCountAction } from "@/actions/chat.action";
import NavbarLogoutButton from "./NavbarLogoutButton";
import Link from "next/link";

const Navbar = async ({ userId }: { userId: string }) => {
  const [notificationRes, chatUnreadCount] = await Promise.all([
    getAllNotificationsAction(userId, 1, 20),
    getChatUnreadCountAction(),
  ]);

  return (
    <nav className="!sticky !inset-x-0 !top-0 z-[99] w-full min-w-0 border-b border-dark-400 bg-dark-200/95 px-4 py-3 text-light-900 shadow-sm backdrop-blur-xl sm:flex sm:min-h-16 sm:items-center sm:px-6 lg:px-8">
      <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3">
        <Link
          href="/home"
          className="col-start-1 row-start-1 flex w-fit items-center gap-2 text-sm font-semibold tracking-tight text-light-900 sm:hidden"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary-500 text-xs font-bold text-white">
            TE
          </span>
          <span className="hidden min-[480px]:inline">Talents Explore</span>
        </Link>
        <div className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:col-start-1 sm:row-start-1 sm:max-w-sm">
          <UserTagAndSearch isTag={false} />
        </div>
        <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-2">
            <Theme />
            <ChatNavButton
              key={userId}
              accountId={userId}
              unreadCount={chatUnreadCount.oneToOne}
            />
            <NotificationSheet data={notificationRes} />
          </div>
          <span aria-hidden="true" className="h-6 w-px bg-dark-400" />
          <div className="pl-1">
            <NavbarLogoutButton userId={userId} />
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
