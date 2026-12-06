"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BarChart3,
  Edit3,
  Eye,
  Film,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ThumbsUp,
  Trash2,
  Users,
} from "lucide-react";
import { apiFetch, formatRelativeDate, formatViews } from "@/lib/api";
import type {
  ChannelAnalyticsDto,
  ChannelProfileDto,
  ChannelVideosResponse,
} from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const channelSchema = z.object({
  name: z.string().min(2, "Channel name must be at least 2 characters"),
  about: z.string().max(1000, "About section is too long"),
});

type ChannelFormValues = z.infer<typeof channelSchema>;

export default function StudioPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<"videos" | "analytics" | "channel">("videos");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "views" | "title">("newest");

  const { data: channel } = useQuery({
    queryKey: ["channel", "me"],
    queryFn: () => apiFetch<ChannelProfileDto>("/api/channels/me"),
    enabled: !!user,
  });

  const { data: videosData, isLoading: videosLoading } = useQuery({
    queryKey: ["channel", "me", "videos", { search, sort }],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      qs.set("sort", sort);
      return apiFetch<ChannelVideosResponse>(
        `/api/channels/me/videos?${qs.toString()}`
      );
    },
    enabled: !!user && tab === "videos",
  });

  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ["channel", "me", "analytics"],
    queryFn: () => apiFetch<ChannelAnalyticsDto>("/api/channels/me/analytics"),
    enabled: !!user && tab === "analytics",
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/videos/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["channel", "me"] });
      addToast("Video deleted", "info");
    },
    onError: () => addToast("Failed to delete video", "error"),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChannelFormValues>({
    resolver: zodResolver(channelSchema),
    defaultValues: { name: "", about: "" },
  });

  useEffect(() => {
    if (channel) {
      reset({ name: channel.name, about: channel.about || "" });
    }
  }, [channel, reset]);

  const onSaveChannel = async (values: ChannelFormValues) => {
    try {
      await apiFetch("/api/channels/me", {
        method: "PUT",
        body: JSON.stringify(values),
      });
      queryClient.invalidateQueries({ queryKey: ["channel", "me"] });
      addToast("Channel settings saved!", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Could not update channel",
        "error"
      );
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading Studio...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-white">Creator Studio</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Please sign in to manage your channel, videos, and analytics.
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {channel?.name || "Creator Studio"}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {channel ? `${channel.subscribersCount} subscribers` : "Manage your content"}
          </p>
        </div>

        <Link
          href="/studio/upload"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition"
        >
          <Plus className="w-4 h-4" />
          Upload Video
        </Link>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-zinc-800 pb-3 overflow-x-auto">
        <button
          onClick={() => setTab("videos")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "videos"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Film className="w-4 h-4" />
          Videos
        </button>
        <button
          onClick={() => setTab("analytics")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "analytics"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Analytics
        </button>
        <button
          onClick={() => setTab("channel")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "channel"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Settings className="w-4 h-4" />
          Channel Settings
        </button>
      </div>

      {/* Videos Tab */}
      {tab === "videos" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter your videos..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-4 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
              />
            </div>

            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as "newest" | "views" | "title")
              }
              className="rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm text-zinc-200 focus:border-red-500 focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="views">Sort: Most Viewed</option>
              <option value="title">Sort: Title (A-Z)</option>
            </select>
          </div>

          {videosLoading ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Loading videos...
            </div>
          ) : !videosData?.items.length ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 py-14 text-center">
              <p className="text-sm text-zinc-400">No videos uploaded yet.</p>
              <Link
                href="/studio/upload"
                className="mt-3 inline-block text-sm text-red-400 hover:underline"
              >
                Upload your first video
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/30">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-800 bg-zinc-900/70 text-xs uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Video</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Views</th>
                    <th className="px-4 py-3">Likes</th>
                    <th className="px-4 py-3">Comments</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {videosData.items.map((v) => (
                    <tr key={v.id} className="hover:bg-zinc-900/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={v.thumbnailUrl}
                            alt={v.title}
                            className="h-12 w-20 rounded-lg object-cover bg-zinc-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/watch?id=${v.id}`}
                              className="font-medium text-zinc-100 hover:text-red-400 line-clamp-1"
                            >
                              {v.title}
                            </Link>
                            <p className="text-xs text-zinc-500">
                              {formatRelativeDate(v.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{v.categoryName}</td>
                      <td className="px-4 py-3 text-zinc-300">
                        {formatViews(v.views)}
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{v.likesCount}</td>
                      <td className="px-4 py-3 text-zinc-300">
                        {v.commentsCount}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/studio/edit?id=${v.id}`}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() => {
                              if (confirm(`Delete "${v.title}"?`)) {
                                deleteMutation.mutate(v.id);
                              }
                            }}
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-950 hover:text-red-400"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Analytics Tab */}
      {tab === "analytics" && (
        <div className="space-y-6">
          {analyticsLoading || !analytics ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Loading analytics...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Eye className="w-4 h-4 text-sky-400" />
                    Total Views
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.totalViews.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Users className="w-4 h-4 text-red-400" />
                    Subscribers
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.subscribersCount.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <ThumbsUp className="w-4 h-4 text-emerald-400" />
                    Total Likes
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.totalLikes.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <MessageSquare className="w-4 h-4 text-amber-400" />
                    Comments
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.totalComments.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                  <h2 className="mb-4 text-sm font-semibold text-white">
                    Top Performing Videos
                  </h2>
                  <div className="space-y-3">
                    {analytics.topVideos.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-zinc-950/60 px-3.5 py-2.5 text-sm"
                      >
                        <Link
                          href={`/watch?id=${v.id}`}
                          className="truncate font-medium text-zinc-200 hover:text-red-400"
                        >
                          {v.title}
                        </Link>
                        <span className="shrink-0 text-xs text-zinc-400">
                          {formatViews(v.views)} views • {v.likesCount} likes
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                  <h2 className="mb-4 text-sm font-semibold text-white">
                    Views by Category
                  </h2>
                  <div className="space-y-3">
                    {analytics.viewsByCategory.map((c) => (
                      <div
                        key={c.category}
                        className="flex items-center justify-between rounded-xl bg-zinc-950/60 px-3.5 py-2.5 text-sm"
                      >
                        <span className="font-medium text-zinc-200">
                          {c.category} ({c.videoCount})
                        </span>
                        <span className="text-xs text-zinc-400">
                          {c.totalViews.toLocaleString()} views
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Channel Settings Tab */}
      {tab === "channel" && (
        <form
          onSubmit={handleSubmit(onSaveChannel)}
          className="max-w-xl space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Channel Name
            </label>
            <input
              {...register("name")}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              About Channel
            </label>
            <textarea
              rows={4}
              {...register("about")}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
            {errors.about && (
              <p className="mt-1 text-xs text-red-400">{errors.about.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>
        </form>
      )}
    </div>
  );
}
