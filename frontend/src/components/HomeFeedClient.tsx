"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Flame, Clock, Film } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { VideoFeedResponse } from "@/lib/types";
import { VideoCard } from "@/components/VideoCard";

export function HomeFeedClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const search = searchParams.get("search") || "";
  const urlCategory = Number(searchParams.get("categoryId"));
  const initialCategory = Number.isInteger(urlCategory) && urlCategory > 0 ? urlCategory : null;
  const initialSort = searchParams.get("sort") === "views" ? "views" : "newest";
  const urlPage = Number(searchParams.get("page"));
  const initialPage = Number.isInteger(urlPage) && urlPage > 0 ? urlPage : 1;

  const [categoryId, setCategoryId] = useState<number | null>(initialCategory);
  const [sort, setSort] = useState<"newest" | "views">(initialSort);
  const [page, setPage] = useState(initialPage);

  useEffect(() => {
    setCategoryId(initialCategory);
    setSort(initialSort);
    setPage(initialPage);
  }, [initialCategory, initialSort, initialPage]);

  const updateFeedParams = (next: {
    search?: string;
    categoryId?: number | null;
    sort?: "newest" | "views";
    page?: number;
  }) => {
    const nextSearch = next.search !== undefined ? next.search : search;
    const nextCat = next.categoryId !== undefined ? next.categoryId : categoryId;
    const nextSort = next.sort !== undefined ? next.sort : sort;
    const nextPage = next.page !== undefined ? next.page : page;

    setCategoryId(nextCat);
    setSort(nextSort);
    setPage(nextPage);

    const qs = new URLSearchParams();
    if (nextSearch) qs.set("search", nextSearch);
    if (nextCat) qs.set("categoryId", String(nextCat));
    if (nextSort !== "newest") qs.set("sort", nextSort);
    if (nextPage > 1) qs.set("page", String(nextPage));
    const queryStr = qs.toString();
    router.replace(queryStr ? `/?${queryStr}` : "/", { scroll: false });
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["videos", { search, categoryId, sort, page }],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (categoryId) qs.set("categoryId", String(categoryId));
      qs.set("sort", sort);
      qs.set("page", String(page));
      qs.set("pageSize", "12");
      return apiFetch<VideoFeedResponse>(`/api/videos?${qs.toString()}`);
    },
  });

  const categories = data?.categories ?? [];
  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Filter & Sort bar */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button
            onClick={() => updateFeedParams({ categoryId: null, page: 1 })}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              categoryId === null
                ? "bg-white text-zinc-950"
                : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800"
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => updateFeedParams({ categoryId: cat.id, page: 1 })}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                categoryId === cat.id
                  ? "bg-white text-zinc-950"
                  : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => updateFeedParams({ sort: "newest", page: 1 })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              sort === "newest"
                ? "bg-red-600 text-white"
                : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Newest
          </button>
          <button
            onClick={() => updateFeedParams({ sort: "views", page: 1 })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              sort === "views"
                ? "bg-red-600 text-white"
                : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            Most Viewed
          </button>
        </div>
      </div>

      {search && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-2.5 text-sm">
          <span>
            Search results for <strong className="text-white">&ldquo;{search}&rdquo;</strong>
          </span>
          <button
            onClick={() => router.push("/")}
            className="text-xs text-red-400 hover:text-red-300"
          >
            Clear search
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse flex flex-col gap-2.5">
              <div className="aspect-video w-full rounded-xl bg-zinc-900" />
              <div className="flex gap-3">
                <div className="h-9 w-9 rounded-full bg-zinc-900 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-5/6 rounded bg-zinc-900" />
                  <div className="h-3 w-1/2 rounded bg-zinc-900" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
          <p className="text-sm text-red-300">
            Could not load videos right now. Please try again in a moment.
          </p>
          <button
            onClick={() => refetch()}
            className="mt-4 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/30 py-16 text-center">
          <Film className="w-10 h-10 text-zinc-600 mb-3" />
          <p className="text-base font-medium text-zinc-300">No videos found</p>
          <p className="text-xs text-zinc-500 mt-1">
            Try clearing your search or selecting another category.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>

          {data && data.totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => updateFeedParams({ page: page - 1 })}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
              >
                Previous
              </button>
              <span className="text-xs text-zinc-400 px-2">
                Page {page} of {data.totalPages}
              </span>
              <button
                disabled={page >= data.totalPages}
                onClick={() => updateFeedParams({ page: page + 1 })}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
