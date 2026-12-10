"use client";

import { useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";

export default function ConfirmLogoutButton({
  children,
  className,
  onConfirm,
  ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  onConfirm: () => Promise<void>;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function confirmLogout() {
    if (pending) return;
    setPending(true);
    setError(false);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setError(false);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          aria-label={ariaLabel}
          title={ariaLabel}
          className={className}
        >
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-[360px] gap-0 overflow-hidden rounded-2xl border-dark-400 bg-dark-100 p-0 text-light-900 shadow-xl">
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-dark-300 text-light-700">
            <LogOut aria-hidden="true" className="size-[18px]" />
          </div>
          <div className="min-w-0">
            <AlertDialogTitle className="text-base">Log out?</AlertDialogTitle>
            <AlertDialogDescription className="mt-0.5 text-sm text-light-700">
              You’ll need to sign in again to use your account.
            </AlertDialogDescription>
            {error && (
              <p
                role="alert"
                className="mt-2 text-sm text-rose-700 dark:text-rose-300"
              >
                Unable to log out. Please try again.
              </p>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-dark-400 bg-dark-200 px-4 py-2.5 sm:px-5">
          <AlertDialogCancel
            disabled={pending}
            className="mt-0 h-9 rounded-lg border-dark-400 bg-dark-100 px-3 text-light-900 hover:bg-dark-300"
          >
            Cancel
          </AlertDialogCancel>
          <Button
            type="button"
            disabled={pending}
            onClick={confirmLogout}
            className="h-9 rounded-lg bg-rose-700 px-3 text-white hover:bg-rose-800"
          >
            {pending ? "Logging out..." : "Log out"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
