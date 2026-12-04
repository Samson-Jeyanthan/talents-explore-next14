"use client";

import { useEffect, useRef, useState } from "react";
import { searchPeopleTag } from "@/actions/search.action";
import { privacyBoolean } from "@/lib/utils/profilePrivacy";

export interface PeopleResult {
  _id: string;
  userName: string;
  firstName: string;
  lastName: string;
  profileImage: string | null;
  canMention?: boolean;
}

const PEOPLE_PAGE_SIZE = 20;
type PeoplePager = {
  page: number;
  failedPage: number;
  busy: boolean;
  hasMore: boolean;
  seen: Set<string>;
  request: (page: number) => Promise<void>;
};

function normalizePeople(rows: any[]): PeopleResult[] {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const seen = new Set<string>();
  return rows
    .filter((item) => {
      if (!item?._id || seen.has(item._id)) return false;
      seen.add(item._id);
      return true;
    })
    .map((item) => ({
      _id: item._id,
      userName:
        text(item.userName) || text(item.personalInfo?.firstName) || "user",
      firstName:
        text(item.personalInfo?.firstName) ||
        text(item.firstName) ||
        text(item.userName) ||
        "User",
      lastName: text(item.personalInfo?.lastName) || text(item.lastName),
      profileImage:
        text(item.personalInfo?.profileImage) ||
        text(item.profileImage) ||
        null,
      canMention: privacyBoolean(
        item.permissions?.canMention ??
          item.permissions?.canTag ??
          item.canMention,
      ),
    }));
}

export function usePeopleSearch(query: string, viewerId?: string) {
  const [items, setItems] = useState<PeopleResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const version = useRef(0);
  const pager = useRef<PeoplePager | null>(null);
  const term = query.trim();
  useEffect(() => {
    const generation = version;
    const current = ++version.current;
    setItems([]);
    setError("");
    setHasMore(false);
    setLoadingMore(false);
    pager.current = null;
    if (!term || !viewerId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const state: PeoplePager = {
      page: 0,
      failedPage: 1,
      busy: false,
      hasMore: false,
      seen: new Set(),
      request: async () => {},
    };
    const request = async (page: number) => {
      if (state.busy || current !== version.current) return;
      state.busy = true;
      state.failedPage = page;
      setError("");
      setLoading(page === 1);
      setLoadingMore(page > 1);
      try {
        const result = await searchPeopleTag(
          viewerId,
          term,
          page,
          PEOPLE_PAGE_SIZE,
        );
        if (current !== version.current) return;
        if (result.status !== "7400" || !Array.isArray(result.response)) {
          setError(
            result.message || "Unable to search users. Please try again.",
          );
          return;
        }
        const rows = normalizePeople(result.response);
        const fresh = rows.filter((person) => !state.seen.has(person._id));
        rows.forEach((person) => state.seen.add(person._id));
        setItems((previous) =>
          page === 1 ? rows : fresh.length ? [...previous, ...fresh] : previous,
        );
        state.page = page;
        state.hasMore =
          result.response.length >= PEOPLE_PAGE_SIZE && fresh.length > 0;
        setHasMore(state.hasMore);
      } catch {
        if (current === version.current)
          setError("Unable to search users. Please try again.");
      } finally {
        state.busy = false;
        if (current === version.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };
    state.request = request;
    pager.current = state;
    const timer = setTimeout(() => request(1), 300);
    return () => {
      clearTimeout(timer);
      generation.current++;
    };
  }, [term, viewerId]);
  return {
    items,
    loading,
    error,
    loadingMore,
    hasMore,
    loadMore: () => {
      const state = pager.current;
      if (state?.hasMore) return state.request(state.page + 1);
    },
    retry: () => {
      const state = pager.current;
      if (state) return state.request(state.failedPage);
    },
  };
}
