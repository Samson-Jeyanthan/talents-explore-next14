"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { searchAction } from "@/actions/search.action";
import { FeedPagination } from "@/lib/utils/feedPagination";
import {
  EXPLORE_PAGE_SIZE,
  type ExploreItem,
  type SearchQuery,
} from "@/lib/utils/explore";
import ExplorePostCard from "@/components/cards/ExplorePostCard";
import AllTalentsCard from "@/components/cards/AllTalentsCard";
import ExploreFeedCard from "@/components/cards/ExploreFeedCard";
import { Button } from "@/components/ui/button";

export default function ExploreResults({ query }: { query: SearchQuery }) {
  const controller = useRef(
    new FeedPagination<ExploreItem>([], EXPLORE_PAGE_SIZE),
  ).current;
  const mounted = useRef(true);
  const refreshVersion = useRef(0);
  const [state, setState] = useState(() => controller.snapshot());
  const [refreshing, setRefreshing] = useState(true);
  const [refreshError, setRefreshError] = useState("");
  const queryKey = JSON.stringify(query);
  const loadPage = useCallback(
    async (pageNo: number) => {
      const result = await searchAction({
        ...JSON.parse(queryKey),
        pageNo,
        pageSize: EXPLORE_PAGE_SIZE,
      });
      return result.status === "7400"
        ? result.response
        : { message: result.message };
    },
    [queryKey],
  );
  const refresh = useCallback(
    async (isActive: () => boolean) => {
      const version = ++refreshVersion.current;
      const active = () => isActive() && version === refreshVersion.current;
      setRefreshing(true);
      setRefreshError("");
      setState(controller.snapshot());
      try {
        const result = await loadPage(1);
        if (!active()) return;
        if (!Array.isArray(result)) throw new Error(result.message);
        await controller.refresh(result, loadPage);
        if (active()) setState(controller.snapshot());
      } catch (error) {
        if (active())
          setRefreshError(
            error instanceof Error
              ? error.message
              : "Unable to refresh results. Please try again.",
          );
      } finally {
        if (active()) setRefreshing(false);
      }
    },
    [controller, loadPage],
  );
  const load = useCallback(async () => {
    if (refreshError) return refresh(() => mounted.current);
    const pending = controller.load(loadPage);
    setState(controller.snapshot());
    await pending;
    if (mounted.current) setState(controller.snapshot());
  }, [controller, loadPage, refresh, refreshError]);
  const invalidate = useCallback(() => {
    refreshVersion.current++;
    controller.invalidate();
  }, [controller]);
  useEffect(() => {
    mounted.current = true;
    let active = true;
    refresh(() => active);
    return () => {
      active = false;
      mounted.current = false;
      invalidate();
    };
  }, [invalidate, refresh, query]);
  const loading = state.loading || refreshing;
  const error = refreshError || state.error;
  const feed = query.searchType === "FEED" || query.searchType === "SHARE";
  const label =
    query.searchType === "TALENT"
      ? "talents"
      : query.searchType === "SHARE"
        ? "shared content"
        : query.searchType === "FEED"
          ? "posts"
          : "posts and shared content";
  return (
    <section
      className="flex w-full min-w-0 flex-col gap-4"
      aria-label={`Explore ${label}`}
      aria-busy={loading}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-semibold text-light-900">
          {query.searchText
            ? `Results for “${query.searchText}”`
            : `Explore ${label}`}
        </h2>
        <Button
          type="button"
          aria-label="Refresh search results"
          disabled={loading}
          className="shad-button_secondary shrink-0"
          onClick={() => refresh(() => mounted.current)}
        >
          {refreshing ? "Refreshing..." : "Refresh results"}
        </Button>
      </div>
      <div
        className={
          query.searchType === "TALENT"
            ? "grid w-full min-w-0 grid-cols-1 items-start gap-4 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
            : "grid w-full min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-3"
        }
      >
        {state.items.map((item, index) =>
          query.searchType === "TALENT" ? (
            <AllTalentsCard
              key={item._id}
              allTalentsCard={item as any}
              index={index}
            />
          ) : feed ? (
            <ExploreFeedCard key={item._id} item={item} index={index} />
          ) : (
            <ExplorePostCard key={item._id} postCard={item} index={index} />
          ),
        )}
      </div>
      {loading && (
        <p role="status" className="py-4 text-center text-sm text-light-500">
          Loading {label}...
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-dark-400 p-4 text-sm text-light-700"
        >
          <p>{error}</p>
          <Button
            type="button"
            disabled={loading}
            onClick={load}
            className="shad-button_secondary mt-3"
          >
            Try again
          </Button>
        </div>
      )}
      {!loading && !error && state.page > 0 && !state.items.length && (
        <p className="py-8 text-center text-sm text-light-500">
          No {label} found. Try a different search or clear your filters.
        </p>
      )}
      {!loading && !error && state.hasMore && (
        <Button
          type="button"
          onClick={load}
          className="shad-button_secondary self-center"
        >
          Load more {label}
        </Button>
      )}
    </section>
  );
}
