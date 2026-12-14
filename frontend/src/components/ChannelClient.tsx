"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Clock,
  Eye,
  Film,
  Flame,
  Settings,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  apiFetch,
  formatRelativeDate,
  formatViews,
  resolveApiUrl,
} from "@/lib/api";
import type {
  PublicChannelDto,
  PublicChannelVideosResponse,
} from "@/lib/types";
import { VideoCard } from "@/components/VideoCard";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

export function ChannelClient({ idOrHandle }: { idOrHandle: string }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<"videos" | "about">("videos");
  const [sort, setSort] = useState<"newest" | "views">("newest");
  const [page, setPage] = useState(1);

  const {
    data: channel,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["channel", "public", idOrHandle],
    queryFn: () =>
      apiFetch<PublicChannelDto>(
        `/api/channels/${encodeURIComponent(idOrHandle)}`
      ),
  });

  const { data: videosData, isLoading: videosLoading } = useQuery({
    queryKey: ["channel", "public", channel?.id, "videos", { sort, page }],
    queryFn: () =>
      apiFetch<PublicChannelVideosResponse>(
        `/api/channels/${channel!.id}/videos?sort=${sort}&page=${page}&pageSize=12`
      ),
    enabled: !!channel?.id && tab === "videos",
  });

  const subscribeMutation = useMutation({
    mutationFn: (channelId: number) =>
      apiFetch<{ isSubscribed: boolean; subscribersCount: number }>(
        `/api/channels/${channelId}/subscribe`,
        { method: "POST" }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<PublicChannelDto>(
        ["channel", "public", idOrHandle],
        (old) => (old ? { ...old, ...res } : old)
      );
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      addToast(
        res.isSubscribed ? "Subscribed to channel!" : "Unsubscribed",
        "info"
      );
    },
    onError: () => addToast("Please sign in to subscribe", "error"),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
        <div className="h-44 sm:h-56 w-full animate-pulse rounded-2xl bg-zinc-900" />
        <div className="h-20 w-72 animate-pulse rounded-xl bg-zinc-900" />
      </div>
    );
  }

  if (isError || !channel) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-white">Channel not found</h1>
        <p className="mt-2 text-sm text-zinc-400">
          This channel may not exist or could not be loaded right now.
        </p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            onClick={() => refetch()}
            className="rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
          <Link
            href="/"
            className="rounded-full border border-zinc-700 px-5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const videos = videosData?.items ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Banner */}
      <div className="relative h-36 sm:h-52 w-full overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-r from-red-950/70 via-zinc-900 to-zinc-950">
        {channel.bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={resolveApiUrl(channel.bannerUrl)}
            alt={`${channel.name} banner`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center opacity-20">
            <Film className="h-16 w-16 text-red-500" />
          </div>
        )}
      </div>

      {/* Header */}
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {channel.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolveApiUrl(channel.avatarUrl)}
              alt={channel.name}
              className="h-16 w-16 sm:h-20 sm:w-20 rounded-full object-cover border-2 border-zinc-800 bg-zinc-900 shrink-0"
            />
          ) : (
            <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-2xl font-bold text-white uppercase border-2 border-zinc-800">
              {channel.name.slice(0, 2)}
            </div>
          )}

          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-white truncate">
              {channel.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
              {channel.handle && (
                <span className="font-medium text-zinc-300">
                  @{channel.handle}
                </span>
              )}
              <span>•</span>
              <span>{formatViews(channel.subscribersCount)} subscribers</span>
              <span>•</span>
              <span>
                {channel.totalVideos} video{channel.totalVideos === 1 ? "" : "s"}
              </span>
              <span>•</span>
              <span>{formatViews(channel.totalViews)} views</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {channel.isOwner ? (
            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-800 transition"
            >
              <Settings className="w-3.5 h-3.5" />
              Manage in Studio
            </Link>
          ) : (
            <button
              onClick={() => {
                if (!user) {
                  addToast("Please sign in to subscribe", "error");
                  return;
                }
                subscribeMutation.mutate(channel.id);
              }}
              disabled={subscribeMutation.isPending}
              className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition ${
                channel.isSubscribed
                  ? "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                  : "bg-white text-zinc-950 hover:bg-zinc-200"
              }`}
            >
              {channel.isSubscribed ? (
                <>
                  <UserCheck className="w-4 h-4" />
                  Subscribed
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Subscribe
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 mb-6 flex items-center justify-between gap-4 border-b border-zinc-800 pb-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab("videos")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === "videos"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Videos
          </button>
          <button
            onClick={() => setTab("about")}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === "about"
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            About
          </button>
        </div>

        {tab === "videos" && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSort("newest");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                sort === "newest"
                  ? "bg-red-600 text-white"
                  : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Latest
            </button>
            <button
              onClick={() => {
                setSort("views");
                setPage(1);
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                sort === "views"
                  ? "bg-red-600 text-white"
                  : "bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800"
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Popular
            </button>
          </div>
        )}
      </div>

      {/* Videos Tab */}
      {tab === "videos" && (
        <>
          {videosLoading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="animate-pulse space-y-2.5">
                  <div className="aspect-video w-full rounded-xl bg-zinc-900" />
                  <div className="h-4 w-3/4 rounded bg-zinc-900" />
                </div>
              ))}
            </div>
          ) : videos.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 py-16 text-center">
              <Film className="mx-auto mb-3 h-9 w-9 text-zinc-600" />
              <p className="text-sm text-zinc-400">
                This channel hasn&apos;t uploaded any videos yet.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {videos.map((v) => (
                  <VideoCard key={v.id} video={v} />
                ))}
              </div>
              {videosData && videosData.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="px-2 text-xs text-zinc-400">
                    Page {page} of {videosData.totalPages}
                  </span>
                  <button
                    disabled={page >= videosData.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* About Tab */}
      {tab === "about" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
            <h2 className="text-sm font-semibold text-white mb-2">Description</h2>
            <p className="whitespace-pre-wrap text-sm text-zinc-300 leading-relaxed">
              {channel.about || "No channel description provided."}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-3 text-sm">
            <h2 className="text-sm font-semibold text-white">Channel Stats</h2>
            <div className="flex items-center gap-2 text-zinc-300">
              <Users className="w-4 h-4 text-red-400" />
              <span>{channel.subscribersCount.toLocaleString()} subscribers</span>
            </div>
            <div className="flex items-center gap-2 text-zinc-300">
              <Eye className="w-4 h-4 text-sky-400" />
              <span>{channel.totalViews.toLocaleString()} total views</span>
            </div>
            <div className="flex items-center gap-2 text-zinc-300">
              <Film className="w-4 h-4 text-violet-400" />
              <span>{channel.totalVideos} uploaded videos</span>
            </div>
            <div className="flex items-center gap-2 text-zinc-400 text-xs pt-2 border-t border-zinc-800">
              <Calendar className="w-4 h-4" />
              <span>Joined {formatRelativeDate(channel.createdAt)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
