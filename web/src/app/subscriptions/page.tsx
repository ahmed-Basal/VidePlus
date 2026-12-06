"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Radio, Tv } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { SubscriptionsFeedResponse } from "@/lib/types";
import { VideoCard } from "@/components/VideoCard";
import { useAuthStore } from "@/stores/useAuthStore";

export default function SubscriptionsPage() {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["subscriptions", "feed", page],
    queryFn: () =>
      apiFetch<SubscriptionsFeedResponse>(
        `/api/videos/subscriptions?page=${page}&pageSize=12`
      ),
    enabled: !!user,
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading subscriptions...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Radio className="mx-auto w-10 h-10 text-red-500 mb-3" />
        <h1 className="text-xl font-bold text-white">Subscriptions</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to see the latest videos from channels you follow.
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
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <Radio className="w-6 h-6 text-red-500" />
            Subscriptions
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            {data
              ? `Following ${data.subscribedChannelCount} channel${data.subscribedChannelCount === 1 ? "" : "s"}`
              : "Latest uploads from your subscribed creators"}
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse space-y-2.5">
              <div className="aspect-video w-full rounded-xl bg-zinc-900" />
              <div className="h-4 w-3/4 rounded bg-zinc-900" />
              <div className="h-3 w-1/2 rounded bg-zinc-900" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/30 py-16 text-center px-4">
          <Tv className="w-10 h-10 text-zinc-600 mb-3" />
          <p className="text-base font-medium text-zinc-200">
            No videos from subscriptions yet
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Subscribe to creators while watching videos and their uploads will appear here.
          </p>
          <Link
            href="/"
            className="mt-4 rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-500"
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
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs text-zinc-400 px-2">
                Page {page} of {data.totalPages}
              </span>
              <button
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40"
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
