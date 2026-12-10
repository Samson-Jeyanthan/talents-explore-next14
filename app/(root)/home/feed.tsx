"use client";

import { useCallback } from "react";
import { getAllPostsAction } from "@/actions/post.action";
import PaginatedPostFeed from "@/components/widgets/feed/PaginatedPostFeed";
import type { IPost } from "@/types/post.types";

const PAGE_SIZE = 10;

export default function Feed({ initialPosts }: { initialPosts: IPost[] }) {
  const loadPage = useCallback(
    (page: number) => getAllPostsAction(page, PAGE_SIZE),
    [],
  );
  return (
    <PaginatedPostFeed
      initialPosts={initialPosts}
      pageSize={PAGE_SIZE}
      loadPage={loadPage}
      emptyMessage="No posts found in your home feed yet."
      wide
    />
  );
}
