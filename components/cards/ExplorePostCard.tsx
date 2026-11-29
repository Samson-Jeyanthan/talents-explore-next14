"use client";

import Link from "next/link";
import Image from "next/image";
import UserProfileImg from "../others/UserProfileImg";
import { exploreThumbnail, type ExploreItem } from "@/lib/utils/explore";
import { displayRating } from "@/lib/utils/ratings";
import { StarIcon } from "@/public/assets/svgs";
import type { ReactNode } from "react";
import LinkedText from "../others/LinkedText";

export default function ExplorePostCard({
  postCard: item,
  children,
}: {
  postCard: ExploreItem;
  index: number;
  children?: ReactNode;
}) {
  const media = Array.isArray(item.media) ? item.media[0] : item.media;
  const shared =
    item.type === "SHARELINK" ||
    media?.type === "SHARELINK" ||
    !!item.website ||
    !!item.shareLinkThumbnail;
  const author = item.author || {};
  const name =
    typeof author.userName === "string" ? author.userName : "Unknown user";
  const title =
    typeof item.about?.title === "string" && item.about.title.trim()
      ? item.about.title
      : shared
        ? "Shared link"
        : "Untitled post";
  const authorPath =
    typeof author._id === "string" && /^[a-f\d]{24}$/i.test(author._id)
      ? `/profile/${encodeURIComponent(name)}/${author._id}`
      : undefined;
  return (
    <article className="flex h-[30rem] w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-dark-400/50 bg-dark-250">
      <Link
        href={`/post/${item._id}`}
        className="relative block h-48 w-full shrink-0"
        aria-label={title}
      >
        <Image
          unoptimized
          src={exploreThumbnail(item)}
          alt={title}
          width={512}
          height={512}
          className="size-full object-cover"
          onError={(event) => {
            const image = event.currentTarget;
            if (!image.src.endsWith("/assets/images/default-save-folder.png"))
              image.src = "/assets/images/default-save-folder.png";
          }}
        />
        <span className="absolute left-2 top-2 rounded-full bg-dark-250/90 px-2 py-1 text-xs text-light-900">
          {shared
            ? "Shared link"
            : media?.mediaType === "video"
              ? "Video"
              : "Post"}
        </span>
        <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-dark-250/90 fill-custom-100 px-2 py-1 text-xs text-light-900">
          <StarIcon width="12px" height="12px" />
          {displayRating(item.postRating).toFixed(1)}
        </span>
      </Link>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3">
        <Link
          href={`/post/${item._id}`}
          className="line-clamp-2 h-10 shrink-0 break-words text-sm font-medium leading-5 text-light-900"
        >
          {title}
        </Link>
        {authorPath ? (
          <Link
            href={authorPath}
            className="flex h-6 min-w-0 shrink-0 items-center gap-2 text-xs text-light-600"
          >
            <UserProfileImg
              userName={name}
              src={
                typeof author.profileImage === "string"
                  ? author.profileImage
                  : undefined
              }
              className="!size-6 !min-h-6 !min-w-6"
            />
            <span className="truncate">@{name}</span>
          </Link>
        ) : (
          <p className="h-6 shrink-0 truncate text-xs text-light-500">{name}</p>
        )}
        <div className="min-h-10 flex-1 overflow-hidden">
          <p
            className={`${children ? "line-clamp-2" : "line-clamp-6"} break-words text-sm leading-5 text-light-600`}
          >
            <LinkedText
              text={
                typeof item.about?.description === "string"
                  ? item.about.description
                  : ""
              }
            />
          </p>
        </div>
        {children && (
          <div className="h-20 shrink-0 overflow-y-auto">{children}</div>
        )}
        <Link
          href={`/post/${item._id}`}
          className="inline-flex h-10 w-fit shrink-0 items-center gap-1 text-sm font-medium text-blue-600 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 dark:text-blue-400"
        >
          View details <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}
