import { HorzBar, RadialBar } from "@/components/others";
import { TPostProps } from "@/types/post.types";
import React from "react";
import {
  displayRating,
  ratingBreakdown,
  ratingCount,
} from "@/lib/utils/ratings";
import { getPostType } from "@/lib/utils/postEditing";
import { StarIcon } from "@/public/assets/svgs";

type Props = {
  postData: TPostProps;
};

const RatingDetails = ({ postData }: Props) => {
  const creatorRating = displayRating(postData?.about?.ownRating);
  const summary = {
    avgRating: displayRating(postData?.postRating),
    numberOfRating: ratingCount(postData?.numberOfRating),
    oneStar: ratingCount(postData?.rating?.oneStar),
    twoStar: ratingCount(postData?.rating?.twoStar),
    threeStar: ratingCount(postData?.rating?.threeStar),
    fourStar: ratingCount(postData?.rating?.fourStar),
    fiveStar: ratingCount(postData?.rating?.fiveStar),
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-sm font-medium text-light-900">
          {getPostType(postData) === "SHARELINK"
            ? "User Rating"
            : "Talent Rating"}
        </h2>
        <div
          className="flex gap-1"
          role="img"
          aria-label={`Creator rating: ${creatorRating} out of 5 stars`}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <span
              key={value}
              className={
                value <= creatorRating ? "fill-custom-100" : "fill-light-500"
              }
            >
              <StarIcon width="18px" height="18px" />
            </span>
          ))}
        </div>
      </div>
      <h2 className="text-sm font-medium text-light-900">Public Ratings</h2>
      <div className="flex w-full flex-wrap items-center justify-start gap-4">
        <HorzBar ratingCounts={ratingBreakdown(summary)} />
        <RadialBar
          avgRating={summary.avgRating}
          peopleCount={summary.numberOfRating}
        />
      </div>
    </div>
  );
};

export default RatingDetails;
