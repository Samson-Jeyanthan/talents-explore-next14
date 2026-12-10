"use client";

import { LogOut } from "lucide-react";
import { logoutAction } from "@/actions/auth.action";
import { INITIAL_USER, useUserContext } from "@/context/AuthProvider";
import { handleClearStorage } from "@/lib/functions/auth.functions";
import ConfirmLogoutButton from "./ConfirmLogoutButton";

export default function NavbarLogoutButton({ userId }: { userId: string }) {
  const { setUser } = useUserContext();

  async function logout() {
    try {
      await logoutAction(userId);
    } finally {
      await handleClearStorage();
      setUser(INITIAL_USER);
      window.location.assign("/sign-in");
    }
  }

  return (
    <ConfirmLogoutButton
      ariaLabel="Log out"
      onConfirm={logout}
      className="group size-9 rounded-full border border-dark-400 bg-dark-300 p-0 text-light-600 shadow-none transition-colors hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-500 focus-visible:ring-rose-500"
    >
      <LogOut aria-hidden="true" className="size-[18px]" />
    </ConfirmLogoutButton>
  );
}
