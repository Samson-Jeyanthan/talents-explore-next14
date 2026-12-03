"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { X } from "lucide-react";
import { getActiveAdvertisementAction } from "@/actions/advertisement.action";
import { useUserContext } from "@/context/AuthProvider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import LinkedText from "@/components/others/LinkedText";
import type { ActiveAdvertisement } from "@/lib/utils/startup-advertisement";

function AdvertisementSession({
  viewerId,
  dashboard,
}: {
  viewerId: string;
  dashboard: boolean;
}) {
  const [ad, setAd] = useState<ActiveAdvertisement | null>(null);
  const [mediaFailed, setMediaFailed] = useState(false);
  const handled = useRef(false);
  const request = useRef<Promise<ActiveAdvertisement | null> | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumeVideo = useRef(false);

  useEffect(() => {
    if (!dashboard || handled.current) return;
    let current = true;
    // A shared promise prevents duplicate requests during Strict Mode effects
    // and keeps navigation between the two dashboard feeds from refetching.
    request.current ||= getActiveAdvertisementAction(viewerId);
    request.current
      .then((result) => {
        if (!current) return;
        handled.current = true;
        setAd(result);
      })
      .catch(() => {
        if (current) handled.current = true;
      });
    return () => {
      current = false;
    };
  }, [viewerId, dashboard]);

  useEffect(() => {
    const player = videoRef.current;
    if (!player || !dashboard || !ad?.isVideo || mediaFailed) return;
    const visibility = () => {
      if (document.hidden) {
        resumeVideo.current = !player.paused;
        player.pause();
      } else if (resumeVideo.current) {
        resumeVideo.current = false;
        player.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      player.pause();
    };
  }, [ad?.mediaUrl, ad?.isVideo, dashboard, mediaFailed]);

  const dismiss = () => {
    handled.current = true;
    setAd(null);
  };
  if (!dashboard || !ad) return null;
  const hasCopy = Boolean(ad.title || ad.description);
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent
        className="flex h-[85dvh] max-h-[760px] w-[calc(100vw_-_2rem)] max-w-md flex-col gap-0 overflow-hidden rounded-2xl border border-dark-400 bg-dark-250 p-3 shadow-2xl"
        aria-describedby={ad.description ? "startup-ad-description" : undefined}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <button
          type="button"
          aria-label="Close advertisement"
          onClick={dismiss}
          className="absolute right-5 top-5 z-10 grid size-9 place-items-center rounded-full bg-dark-250/95 text-primary-500 shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
        <div
          className={`relative min-h-0 overflow-hidden rounded-xl bg-dark-300 ${hasCopy ? "h-[min(360px,45dvh)] shrink-0" : "flex-1"}`}
        >
          {mediaFailed ? (
            <p
              role="status"
              className="grid size-full place-items-center p-5 text-center text-sm text-light-700"
            >
              Advertisement media could not be loaded.
            </p>
          ) : ad.isVideo ? (
            <video
              ref={videoRef}
              src={ad.mediaUrl}
              className="size-full object-cover"
              autoPlay
              muted
              loop
              playsInline
              controls
              aria-label={ad.title || "Advertisement video"}
              onPlay={() => {
                if (document.hidden) {
                  resumeVideo.current = true;
                  videoRef.current?.pause();
                }
              }}
              onError={() => setMediaFailed(true)}
            />
          ) : (
            <Image
              src={ad.mediaUrl}
              alt={ad.title || "Advertisement"}
              width={960}
              height={960}
              unoptimized
              className="size-full object-cover"
              onError={() => setMediaFailed(true)}
            />
          )}
        </div>
        <div
          className={
            hasCopy
              ? "min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1 pt-3"
              : "sr-only"
          }
        >
          <DialogTitle
            className={
              ad.title ? "text-lg font-semibold text-primary-500" : "sr-only"
            }
          >
            {ad.title || "Advertisement"}
          </DialogTitle>
          {ad.description && (
            <DialogDescription id="startup-ad-description" asChild>
              <div className="mt-2 text-sm leading-6 text-light-600">
                <LinkedText text={ad.description} />
              </div>
            </DialogDescription>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function StartupAdvertisement() {
  const { user } = useUserContext();
  const pathname = usePathname();
  const viewerId = user.currentUserId;
  if (!viewerId) return null;
  return (
    <AdvertisementSession
      key={viewerId}
      viewerId={viewerId}
      dashboard={pathname === "/home" || pathname === "/share-feed"}
    />
  );
}
