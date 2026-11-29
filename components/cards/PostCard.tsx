"use client";
import ExpandableDescription from "@/components/others/ExpandableDescription";

import { IPost } from "@/types/post.types";
import { useUserContext } from "@/context/AuthProvider";
import { MotionDiv } from "../others/MotionDiv";
import UserProfileImg from "../others/UserProfileImg";
import Link from "next/link";
import { StarIcon } from "@/public/assets/svgs";
import { getFormattedDecimal } from "@/lib/utils";
import { PostOptions } from "../options";
import SharePostButton from "@/components/buttons/SharePostButton";
import { PostFeedCarousel } from "../widgets";
import { StarRating } from "../inputs";
import { CommentModal, SaveCollectionModal } from "../modals";
import { getPostVisibilityState } from "@/lib/utils/profilePrivacy";
import { getPostType } from "@/lib/utils/postEditing";
import { usePathname } from "next/navigation";
import { postViewerRating, ratingCount } from "@/lib/utils/ratings";
import { postHashtags } from "@/lib/utils/post-hashtags";

interface Props {
  postFeedCard: IPost;
  index: number;
  unoptimizedMedia?: boolean;
}

const variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 },
};

const PostCard = ({ postFeedCard, index, unoptimizedMedia = false }: Props) => {
  const pathname = usePathname();
  const postLink = `/post/${postFeedCard._id}`;
  const userProfile = `/profile/${postFeedCard.author.userName}/${postFeedCard.author._id}`;
  const { user } = useUserContext();
  const hashtags = postHashtags(postFeedCard.about.keywords);
  const visibility = getPostVisibilityState(
    postFeedCard,
    user.currentUserId === postFeedCard.author._id,
  );
  return (
    <MotionDiv
      variants={variants}
      initial="hidden"
      animate="visible"
      transition={{
        delay: index * 0.15,
        ease: "easeInOut",
        duration: 0.3,
      }}
      viewport={{ amount: 0 }}
      className="relative flex flex-col gap-3 rounded-[28px] border-2 border-dark-300 bg-dark-250 p-3 text-light-900"
    >
      <div className="flex w-full items-start justify-between">
        <div className="flex items-start gap-2">
          <Link href={userProfile}>
            <UserProfileImg
              src={postFeedCard.author.profileImage}
              userName={postFeedCard.author.userName}
              className="rounded-full"
            />
          </Link>

          <div className="flex flex-col gap-1 ">
            <Link
              href={userProfile}
              className="w-max text-sm lowercase text-light-800"
            >
              @{postFeedCard.author.userName}
            </Link>
            <p className="flex gap-1 text-xs text-light-500">
              {postFeedCard.timeAgo} - {postFeedCard.about.country}
            </p>
          </div>
        </div>

        <div className="flex gap-1">
          <div className="flex-center w-max gap-1.5 rounded bg-custom-100/10 fill-custom-100 px-2 py-[5px]">
            <StarIcon width="13px" height="13px" />
            <p className="text-sm text-custom-100">
              {getFormattedDecimal(postFeedCard.postRating)}
            </p>
          </div>

          <PostOptions
            postType={postFeedCard.website ? "SHARELINK" : "POST"}
            authorId={postFeedCard.author._id}
            isBestWork={postFeedCard.isBestWork}
            postId={postFeedCard._id}
            className="!h-8 border-none !bg-dark-250 p-1"
          />
        </div>
      </div>

      <Link
        href={postLink}
        className="my-1 text-wrap text-lg font-medium first-letter:capitalize"
      >
        {postFeedCard.about.title}
      </Link>

      <PostFeedCarousel
        slides={postFeedCard.media}
        length={postFeedCard.media.length}
        unoptimized={unoptimizedMedia}
      />
      {typeof postFeedCard.website === "string" &&
        /^https?:\/\//i.test(postFeedCard.website) && (
          <a
            href={postFeedCard.website}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-sm text-blue-600 underline dark:text-blue-400"
          >
            {postFeedCard.website}
          </a>
        )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <CommentModal
            postId={postFeedCard._id}
            numberOfComments={postFeedCard.totalComments}
            canComment={visibility.canCommentOnPosts}
            postAuthorId={postFeedCard.author._id}
          />
          <SharePostButton
            postId={postFeedCard._id}
            title={postFeedCard.about.title}
            size="19px"
          />
          <SaveCollectionModal
            postId={postFeedCard._id}
            buttonClassName="!bg-transparent p-0"
          />
        </div>

        {visibility.canRatePosts ? (
          <StarRating
            postId={postFeedCard._id}
            prevRatingValue={postViewerRating(postFeedCard, user.currentUserId)}
            ratingFor={
              getPostType(postFeedCard) === "SHARELINK" ? "SHARE" : "POST"
            }
            authorId={postFeedCard.author._id}
            revalidatePath={pathname}
          />
        ) : (
          <p className="text-xs text-light-500">Ratings private</p>
        )}
      </div>

      <p className="text-xs text-light-500">
        {postFeedCard.totalComments} comments and{" "}
        {ratingCount(postFeedCard.numberOfRating)} ratings
      </p>

      <div className="flex flex-wrap gap-2">
        {postFeedCard.about.mainCategory && (
          <p className="all-post-card-tags text-primary-500">
            {postFeedCard.about.mainCategory}
          </p>
        )}
        {postFeedCard.about.subCategory && (
          <p className="all-post-card-tags text-primary-500">
            {postFeedCard.about.subCategory}
          </p>
        )}
        {postFeedCard.about.skill && (
          <p className="all-post-card-tags text-primary-500">
            {postFeedCard.about.skill}
          </p>
        )}
      </div>

      <ExpandableDescription text={postFeedCard.about.description} />
      {hashtags.length > 0 && (
        <div
          className="flex flex-wrap gap-x-3 gap-y-1"
          aria-label="Post hashtags"
        >
          {hashtags.map((tag) => (
            <Link
              key={tag}
              href={`/explore?q=${encodeURIComponent(tag)}`}
              className="max-w-full break-all text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              {tag}
            </Link>
          ))}
        </div>
      )}
      <Link
        href={postLink}
        className="inline-flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-blue-600 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 dark:text-blue-400"
      >
        View details <span aria-hidden="true">→</span>
      </Link>
    </MotionDiv>
  );
};

export default PostCard;
