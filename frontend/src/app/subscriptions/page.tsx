"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Radio, Tv } from "lucide-react";
import { apiFetch, resolveApiUrl } from "@/lib/api";
import type {
  SubscribedChannelsResponse,
  SubscriptionsFeedResponse,
} from "@/lib/types";
import { VideoCard } from "@/components/VideoCard";
import { useAuthStore } from "@/stores/useAuthStore";

export default function SubscriptionsPage() {
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["subscriptions", "feed", page],
    queryFn: () =>
      apiFetch<SubscriptionsFeedResponse>(
        `/api/videos/subscriptions?page=${page}&pageSize=12`
      ),
    enabled: !!user,
  });

  const { data: channelsData } = useQuery({
    queryKey: ["subscriptions", "channels"],
    queryFn: () =>
      apiFetch<SubscribedChannelsResponse>("/api/subscriptions?page=1&pageSize=30"),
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
  const subscribedChannels = channelsData?.items ?? [];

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

      {subscribedChannels.length > 0 && (
        <div className="mb-6 flex items-center gap-3 overflow-x-auto pb-2">
          {subscribedChannels.map((ch) => (
            <Link
              key={ch.id}
              href={`/channel?id=${ch.id}`}
              className="group flex shrink-0 items-center gap-2.5 rounded-full border border-zinc-800 bg-zinc-900/70 pl-1.5 pr-4 py-1.5 hover:border-red-500/50 hover:bg-zinc-800/80 transition"
            >
              {ch.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveApiUrl(ch.avatarUrl)}
                  alt={ch.name}
                  className="h-8 w-8 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-xs font-bold text-white uppercase">
                  {ch.name.slice(0, 2)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100 group-hover:text-red-400 truncate max-w-[140px]">
                  {ch.name}
                </p>
                <p className="text-[10px] text-zinc-500">
                  {ch.videoCount} video{ch.videoCount === 1 ? "" : "s"}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}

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
      ) : isError ? (
        <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
          <p className="text-sm text-red-300">
            Could not load your subscriptions feed.
          </p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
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
