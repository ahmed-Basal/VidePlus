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
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";
import {
  apiFetch,
  formatRelativeDate,
  formatViews,
  resolveApiUrl,
  uploadWithProgress,
} from "@/lib/api";
import type {
  ChannelAnalyticsDto,
  ChannelProfileDto,
  ChannelVideosResponse,
} from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const channelSchema = z.object({
  name: z.string().min(2, "Channel name must be at least 2 characters").max(100),
  handle: z.string().max(40).optional(),
  about: z.string().max(1000, "About section is too long"),
  avatarUrl: z.string().max(500).optional(),
  bannerUrl: z.string().max(500).optional(),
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
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<{
    id: number;
    title: string;
  } | null>(null);
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);
  const [bannerProgress, setBannerProgress] = useState<number | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search, sort]);

  const { data: channel } = useQuery({
    queryKey: ["channel", "me"],
    queryFn: () => apiFetch<ChannelProfileDto>("/api/channels/me"),
    enabled: !!user,
  });

  const {
    data: videosData,
    isLoading: videosLoading,
    isError: videosError,
    refetch: refetchVideos,
  } = useQuery({
    queryKey: ["channel", "me", "videos", { search, sort, page }],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search) qs.set("search", search);
      qs.set("sort", sort);
      qs.set("page", String(page));
      qs.set("pageSize", "10");
      return apiFetch<ChannelVideosResponse>(
        `/api/channels/me/videos?${qs.toString()}`
      );
    },
    enabled: !!user && tab === "videos",
  });

  const {
    data: analytics,
    isLoading: analyticsLoading,
    isError: analyticsError,
    refetch: refetchAnalytics,
  } = useQuery({
    queryKey: ["channel", "me", "analytics"],
    queryFn: () => apiFetch<ChannelAnalyticsDto>("/api/channels/me/analytics"),
    enabled: !!user && tab === "analytics",
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/videos/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["channel", "me"] });
      queryClient.invalidateQueries({ queryKey: ["videos"] });
      addToast("Video deleted", "info");
    },
    onError: () => addToast("Failed to delete video", "error"),
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ChannelFormValues>({
    resolver: zodResolver(channelSchema),
    defaultValues: { name: "", handle: "", about: "", avatarUrl: "", bannerUrl: "" },
  });

  const watchedAvatar = watch("avatarUrl");
  const watchedBanner = watch("bannerUrl");

  useEffect(() => {
    if (channel) {
      reset({
        name: channel.name,
        handle: channel.handle || "",
        about: channel.about || "",
        avatarUrl: channel.avatarUrl || "",
        bannerUrl: channel.bannerUrl || "",
      });
    }
  }, [channel, reset]);

  const handleBrandingUpload = async (
    target: "avatarUrl" | "bannerUrl",
    file: File | undefined
  ) => {
    if (!file) return;
    const setProg = target === "avatarUrl" ? setAvatarProgress : setBannerProgress;
    try {
      setProg(0);
      const res = await uploadWithProgress("image", file, (pct) => setProg(pct));
      setValue(target, res.url, { shouldValidate: true });
      addToast(
        `${target === "avatarUrl" ? "Channel avatar" : "Channel banner"} uploaded! Click Save Changes to apply.`,
        "success"
      );
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Image upload failed",
        "error"
      );
    } finally {
      setProg(null);
    }
  };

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

        <div className="flex items-center gap-2">
          {channel && (
            <Link
              href={`/channel?id=${channel.id}`}
              className="inline-flex items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
            >
              View Channel
            </Link>
          )}
          <Link
            href="/studio/upload"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition"
          >
            <Plus className="w-4 h-4" />
            Upload Video
          </Link>
        </div>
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
          ) : videosError ? (
            <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
              <p className="text-sm text-red-300">
                Could not load your channel videos.
              </p>
              <button
                onClick={() => refetchVideos()}
                className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Retry
              </button>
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
                            src={
                              v.thumbnailUrl
                                ? resolveApiUrl(v.thumbnailUrl)
                                : "/placeholder-thumb.svg"
                            }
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
                            aria-label={`Edit ${v.title}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </Link>
                          <button
                            onClick={() =>
                              setPendingDelete({ id: v.id, title: v.title })
                            }
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-950 hover:text-red-400"
                            title="Delete"
                            aria-label={`Delete ${v.title}`}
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

          {videosData && videosData.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
              >
                Previous
              </button>
              <span className="px-2 text-xs text-zinc-400">
                Page {page} of {videosData.totalPages} ({videosData.totalCount} videos)
              </span>
              <button
                disabled={page >= videosData.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-300 disabled:opacity-40 hover:bg-zinc-800"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {/* Analytics Tab */}
      {tab === "analytics" && (
        <div className="space-y-6">
          {analyticsError ? (
            <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
              <p className="text-sm text-red-300">Could not load channel analytics.</p>
              <button
                onClick={() => refetchAnalytics()}
                className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Retry
              </button>
            </div>
          ) : analyticsLoading || !analytics ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Loading analytics...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Film className="w-4 h-4 text-violet-400" />
                    Videos
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.totalVideos.toLocaleString()}
                  </p>
                </div>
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
                    <ThumbsDown className="w-4 h-4 text-zinc-400" />
                    Dislikes
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {analytics.totalDislikes.toLocaleString()}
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
          className="max-w-2xl space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
        >
          {/* Banner Preview & Upload */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Channel Banner
            </label>
            <div className="relative h-28 w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
              {watchedBanner ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveApiUrl(watchedBanner)}
                  alt="Banner preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-zinc-500">
                  No banner image set
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
                <UploadCloud className="w-3.5 h-3.5 text-sky-400" />
                {bannerProgress !== null
                  ? `Uploading banner... ${bannerProgress}%`
                  : "Upload Banner"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleBrandingUpload("bannerUrl", e.target.files?.[0])
                  }
                />
              </label>
              <input
                {...register("bannerUrl")}
                placeholder="Or paste banner image URL..."
                className="flex-1 min-w-[200px] rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Avatar Preview & Upload */}
          <div className="flex flex-wrap items-center gap-4">
            {watchedAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveApiUrl(watchedAvatar)}
                alt="Avatar preview"
                className="h-16 w-16 rounded-full object-cover border border-zinc-700"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-lg font-bold text-white uppercase">
                {(channel?.name || "VP").slice(0, 2)}
              </div>
            )}
            <div className="flex-1 space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
                <UploadCloud className="w-3.5 h-3.5 text-red-400" />
                {avatarProgress !== null
                  ? `Uploading avatar... ${avatarProgress}%`
                  : "Upload Channel Avatar"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    handleBrandingUpload("avatarUrl", e.target.files?.[0])
                  }
                />
              </label>
              <input
                {...register("avatarUrl")}
                placeholder="Or paste avatar image URL..."
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
                Channel Handle (@handle)
              </label>
              <div className="flex items-center rounded-xl border border-zinc-800 bg-zinc-950 px-3">
                <span className="text-sm text-zinc-500">@</span>
                <input
                  {...register("handle")}
                  placeholder="your-channel"
                  className="w-full bg-transparent py-2.5 pl-1 text-sm text-white focus:outline-none"
                />
              </div>
              {errors.handle && (
                <p className="mt-1 text-xs text-red-400">{errors.handle.message}</p>
              )}
            </div>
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
            disabled={isSubmitting || avatarProgress !== null || bannerProgress !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Changes
          </button>
        </form>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete video?"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.title}"? This removes comments, likes, and uploaded files.`
            : ""
        }
        confirmLabel="Delete Video"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
