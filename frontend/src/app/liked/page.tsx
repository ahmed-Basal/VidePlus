"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ThumbsUp } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { LikedVideosResponse } from "@/lib/types";
import { VideoCard } from "@/components/VideoCard";
import { useAuthStore } from "@/stores/useAuthStore";

export default function LikedVideosPage() {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["videos", "liked", page],
    queryFn: () =>
      apiFetch<LikedVideosResponse>(`/api/videos/liked?page=${page}&pageSize=12`),
    enabled: !!user,
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading liked videos...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ThumbsUp className="mx-auto w-10 h-10 text-red-500 mb-3" />
        <h1 className="text-xl font-bold text-white">Liked Videos</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to view all the videos you&apos;ve liked across VidPulse.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-full bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-500"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <ThumbsUp className="w-6 h-6 text-red-500" />
          Liked Videos
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          {data?.totalCount ?? 0} liked video{(data?.totalCount ?? 0) === 1 ? "" : "s"} (newest liked first)
        </p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="animate-pulse space-y-2.5">
              <div className="aspect-video w-full rounded-xl bg-zinc-900" />
              <div className="h-4 w-3/4 rounded bg-zinc-900" />
              <div className="h-3 w-1/2 rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
          <p className="text-sm text-red-300">Could not load liked videos.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 py-16 text-center px-4">
          <ThumbsUp className="mx-auto w-10 h-10 text-zinc-600 mb-3" />
          <p className="text-base font-medium text-zinc-200">
            No liked videos yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Videos you like will show up here automatically.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-500"
          >
            Explore Videos
          </Link>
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
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
              >
                Previous
              </button>
              <span className="px-2 text-xs text-zinc-400">
                Page {page} of {data.totalPages}
              </span>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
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
