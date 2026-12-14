"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Clock,
  ListVideo,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch, formatViews, resolveApiUrl } from "@/lib/api";
import type { PlaylistDetailDto, PlaylistSummaryDto } from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const createPlaylistSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name is too long"),
});

type CreatePlaylistValues = z.infer<typeof createPlaylistSchema>;

export default function PlaylistsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const {
    data: playlists = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["playlists"],
    queryFn: () => apiFetch<PlaylistSummaryDto[]>("/api/playlists"),
    enabled: !!user,
  });

  useEffect(() => {
    if (playlists.length > 0 && !playlists.some((p) => p.id === selectedId)) {
      setSelectedId(playlists[0].id);
    }
  }, [playlists, selectedId]);

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["playlists", selectedId],
    queryFn: () =>
      apiFetch<PlaylistDetailDto>(`/api/playlists/${selectedId}`),
    enabled: !!user && !!selectedId,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreatePlaylistValues>({
    resolver: zodResolver(createPlaylistSchema),
  });

  const onCreate = async (values: CreatePlaylistValues) => {
    try {
      const created = await apiFetch<PlaylistSummaryDto>("/api/playlists", {
        method: "POST",
        body: JSON.stringify(values),
      });
      reset();
      await queryClient.invalidateQueries({ queryKey: ["playlists"] });
      setSelectedId(created.id);
      addToast(`Created playlist "${created.name}"`, "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Failed to create playlist",
        "error"
      );
    }
  };

  const deletePlaylistMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/playlists/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["playlists"] });
      addToast("Playlist deleted", "info");
    },
    onError: () => addToast("Failed to delete playlist", "error"),
  });

  const removeVideoMutation = useMutation({
    mutationFn: ({ playlistId, videoId }: { playlistId: number; videoId: number }) =>
      apiFetch(`/api/playlists/${playlistId}/videos/${videoId}`, {
        method: "DELETE",
      }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["playlists"] });
      queryClient.invalidateQueries({ queryKey: ["video", vars.videoId] });
      addToast("Removed video from playlist", "info");
    },
    onError: () => addToast("Failed to remove video from playlist", "error"),
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading playlists...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ListVideo className="mx-auto w-10 h-10 text-red-500 mb-3" />
        <h1 className="text-xl font-bold text-white">Playlists &amp; Watch Later</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to save videos to Watch Later and organize custom playlists.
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
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <ListVideo className="w-6 h-6 text-red-500" />
          Playlists &amp; Watch Later
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          Organize saved videos into Watch Later or custom collections
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sidebar: Playlists list + Create form */}
        <div className="space-y-4">
          <form
            onSubmit={handleSubmit(onCreate)}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-2.5"
          >
            <label className="block text-xs font-semibold text-zinc-300">
              Create New Playlist
            </label>
            <div className="flex gap-2">
              <input
                {...register("name")}
                placeholder="e.g. .NET Architecture"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            {errors.name && (
              <p className="text-xs text-red-400">{errors.name.message}</p>
            )}
          </form>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 divide-y divide-zinc-800/70 overflow-hidden">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                Loading playlists...
              </div>
            ) : isError ? (
              <div className="p-6 text-center">
                <p className="text-xs text-red-300">Could not load playlists.</p>
                <button
                  onClick={() => refetch()}
                  className="mt-2 rounded-full bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Retry
                </button>
              </div>
            ) : (
              playlists.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full flex items-center justify-between px-4 py-3 text-left transition ${
                    selectedId === p.id
                      ? "bg-zinc-800/80 text-white"
                      : "text-zinc-300 hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {p.isWatchLater ? (
                      <Clock className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <ListVideo className="w-4 h-4 text-zinc-400 shrink-0" />
                    )}
                    <span className="truncate text-sm font-medium">
                      {p.name}
                    </span>
                  </div>
                  <span className="rounded-full bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400">
                    {p.videoCount}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Selected Playlist Videos */}
        <div className="lg:col-span-2">
          {detailLoading || !detail ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-12 text-center text-sm text-zinc-500">
              Select a playlist to view saved videos.
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-5">
              <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-white">{detail.name}</h2>
                  <p className="text-xs text-zinc-400">
                    {detail.items.length} video{detail.items.length === 1 ? "" : "s"}
                  </p>
                </div>
                {!detail.isWatchLater && (
                  <button
                    onClick={() => setConfirmDeleteId(detail.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-950/50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Playlist
                  </button>
                )}
              </div>

              {detail.items.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-500">
                  No videos in this playlist yet. Open any video and click{" "}
                  <strong className="text-zinc-300">Watch Later</strong> or{" "}
                  <strong className="text-zinc-300">Save</strong>.
                </div>
              ) : (
                <div className="space-y-3">
                  {detail.items.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-2.5"
                    >
                      <div className="flex flex-1 gap-3 min-w-0">
                        <Link
                          href={`/watch?id=${v.id}`}
                          className="aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-zinc-900"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={
                              v.thumbnailUrl
                                ? resolveApiUrl(v.thumbnailUrl)
                                : "/placeholder-thumb.svg"
                            }
                            alt={v.title}
                            className="h-full w-full object-cover"
                          />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/watch?id=${v.id}`}
                            className="block text-sm font-semibold text-zinc-100 line-clamp-2 hover:text-red-400"
                          >
                            {v.title}
                          </Link>
                          <p className="mt-1 text-xs text-zinc-400">
                            <Link
                              href={`/channel?id=${v.channelId}`}
                              className="hover:text-zinc-200 transition"
                            >
                              {v.channelName}
                            </Link>{" "}
                            • {formatViews(v.views)} views
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          removeVideoMutation.mutate({
                            playlistId: detail.id,
                            videoId: v.id,
                          })
                        }
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                        title="Remove from playlist"
                        aria-label={`Remove ${v.title} from playlist`}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete playlist?"
        description="This playlist will be permanently deleted. Videos themselves are not deleted."
        confirmLabel="Confirm Delete"
        isLoading={deletePlaylistMutation.isPending}
        onConfirm={() => {
          if (confirmDeleteId !== null) {
            deletePlaylistMutation.mutate(confirmDeleteId);
          }
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
