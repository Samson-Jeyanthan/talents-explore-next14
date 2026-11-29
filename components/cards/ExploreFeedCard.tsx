"use client";

import PostCard from "./PostCard";
import ExplorePostCard from "./ExplorePostCard";
import { exploreFeedPost } from "@/lib/utils/explore-feed";
import type { ExploreItem } from "@/lib/utils/explore";

export default function ExploreFeedCard({
  item,
  index,
}: {
  item: ExploreItem;
  index: number;
}) {
  const post = exploreFeedPost(item);
  return post ? (
    <PostCard postFeedCard={post} index={index} unoptimizedMedia />
  ) : (
    <ExplorePostCard postCard={item} index={index} />
  );
}
