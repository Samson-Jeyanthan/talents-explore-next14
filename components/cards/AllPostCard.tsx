import ExpandableDescription from "@/components/others/ExpandableDescription";
import SharePostButton from "@/components/buttons/SharePostButton";
import { IPost } from "@/types/post.types";
import { MotionDiv } from "../others/MotionDiv";
import Image from "@/components/others/PostMediaImage";
import Link from "next/link";
import { MultiPostIcon, PinIcon, StarIcon } from "@/public/assets/svgs";
import { GoDotFill } from "react-icons/go";
import { FaLocationDot } from "react-icons/fa6";
import { PostOptions } from "../options";
import { profilePostThumbnail } from "@/lib/utils/profile-feed";
import { formatRating, ratingCount } from "@/lib/utils/ratings";

interface Prop {
  allPostCard: IPost;
  index: number;
}

const variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

function AllPostCard({ allPostCard, index }: Prop) {
  const thumbnail = profilePostThumbnail(allPostCard);
  const postLink = `/post/${allPostCard._id}`;

  // eslint-disable-next-line prefer-const
  let isPinned = allPostCard.isBestWork;

  return (
    <MotionDiv
      variants={variants}
      initial="hidden"
      animate="visible"
      transition={{
        delay: Math.min(index, 4) * 0.12,
        ease: "easeInOut",
        duration: 0.2,
      }}
      viewport={{ amount: 0 }}
      className="relative flex w-full min-w-0 flex-col gap-3 rounded-[28px] border-2 border-dark-300 bg-dark-250 p-2 sm:flex-row"
    >
      <Link
        href={postLink}
        className="relative h-60 w-full shrink-0 rounded-lg sm:w-72 lg:w-[22rem]"
      >
        <span className="absolute left-3 top-3 flex gap-2 fill-white">
          {isPinned && <PinIcon height="18px" width="18px" />}

          {allPostCard.media.length > 1 && (
            <MultiPostIcon height="18px" width="18px" />
          )}
        </span>

        <Image
          src={thumbnail}
          unoptimized={
            thumbnail.startsWith("http") &&
            !thumbnail.startsWith(
              "https://te-files-media.s3.eu-west-2.amazonaws.com/",
            )
          }
          alt={allPostCard.about.title}
          width={1024}
          height={512}
          className="size-full rounded-2xl bg-dark-400 object-cover"
        />

        <div className="flex-center absolute bottom-2 right-2 gap-2 rounded-full bg-dark-200 fill-custom-100 p-3 py-2 text-sm text-light-900">
          <StarIcon width="16px" height="16px" />
          {formatRating(allPostCard.postRating)}
        </div>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-2 2xl:gap-1">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <Link
            href={postLink}
            className="min-w-0 flex-1 cursor-pointer truncate pt-2 text-xl font-semibold capitalize text-light-900"
          >
            {allPostCard.about.title}
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <SharePostButton
              postId={allPostCard._id}
              title={allPostCard.about.title}
              label="Share"
              className="min-h-10 px-3"
            />
            <PostOptions
              postType={allPostCard.website ? "SHARELINK" : "POST"}
              authorId={allPostCard.author._id}
              postId={allPostCard._id}
              isBestWork={isPinned}
              className="flex-center !size-10 space-x-1 !px-2"
            />
          </div>
        </div>
        <p className="flex items-center gap-1 text-xs text-light-500">
          <FaLocationDot />
          {allPostCard.about.country} - {allPostCard.about.state}
          <GoDotFill className="text-[8px]" />
          {allPostCard.timeAgo}
        </p>
        <p className="py-1 text-xs text-light-500">
          {ratingCount(allPostCard.numberOfRating)} Ratings
        </p>
        <ExpandableDescription
          text={allPostCard.about.description}
          className="text-justify text-xs text-light-500 first-letter:capitalize 2xl:text-sm"
        />
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={postLink}
            className="inline-flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-blue-600 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 dark:text-blue-400"
          >
            View details <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="mt-auto flex max-w-full flex-wrap justify-end gap-2 pt-2">
          {allPostCard.about.mainCategory && (
            <span className="w-max rounded-lg bg-dark-300 px-4 py-3 text-xs uppercase text-primary-500">
              {allPostCard.about.mainCategory}
            </span>
          )}
          {allPostCard.about.subCategory && (
            <span className="w-max rounded-lg bg-dark-300 px-4 py-3 text-xs uppercase text-primary-500">
              {allPostCard.about.subCategory}
            </span>
          )}
          {allPostCard.about.skill && (
            <span className="w-max rounded-lg bg-dark-300 px-4 py-3 text-xs uppercase text-primary-500">
              {allPostCard.about.skill}
            </span>
          )}
        </div>
      </div>
    </MotionDiv>
  );
}

export default AllPostCard;
