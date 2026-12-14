"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { History, Trash2, X } from "lucide-react";
import {
  apiFetch,
  formatRelativeDate,
  formatViews,
  resolveApiUrl,
} from "@/lib/api";
import type { WatchHistoryItemDto } from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

export default function HistoryPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["history"],
    queryFn: () =>
      apiFetch<{ items: WatchHistoryItemDto[] }>("/api/history"),
    enabled: !!user,
  });

  const removeItemMutation = useMutation({
    mutationFn: (videoId: number) =>
      apiFetch(`/api/history/${videoId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["history"] });
      addToast("Removed from watch history", "info");
    },
    onError: () => addToast("Failed to remove item", "error"),
  });

  const clearAllMutation = useMutation({
    mutationFn: () => apiFetch("/api/history", { method: "DELETE" }),
    onSuccess: () => {
      setConfirmClearOpen(false);
      queryClient.invalidateQueries({ queryKey: ["history"] });
      addToast("Watch history cleared", "info");
    },
    onError: () => addToast("Failed to clear history", "error"),
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading watch history...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <History className="mx-auto w-10 h-10 text-zinc-400 mb-3" />
        <h1 className="text-xl font-bold text-white">Watch History</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to sync your watch history and resume playback across devices.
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
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <History className="w-6 h-6 text-red-500" />
            Watch History
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Synced to your account ({items.length} videos)
          </p>
        </div>

        {items.length > 0 && (
          <button
            onClick={() => setConfirmClearOpen(true)}
            disabled={clearAllMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-red-400 hover:bg-red-950/50 transition"
          >
            <Trash2 className="w-4 h-4" />
            Clear All History
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-zinc-900"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
          <p className="text-sm text-red-300">Could not load watch history.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 py-16 text-center px-4">
          <History className="mx-auto w-10 h-10 text-zinc-600 mb-3" />
          <p className="text-base font-medium text-zinc-200">
            Your watch history is empty
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Videos you watch will appear here automatically.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-500"
          >
            Browse Videos
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct =
              item.durationSeconds > 0
                ? Math.min(
                    100,
                    Math.round((item.progressSeconds / item.durationSeconds) * 100)
                  )
                : 0;
            return (
              <div
                key={item.videoId}
                className="group flex items-start justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-3 hover:bg-zinc-900/70 transition"
              >
                <div className="flex flex-1 gap-3 sm:gap-4 min-w-0">
                  <Link
                    href={`/watch?id=${item.videoId}`}
                    className="relative aspect-video w-36 sm:w-44 shrink-0 overflow-hidden rounded-xl bg-zinc-950"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        item.thumbnailUrl
                          ? resolveApiUrl(item.thumbnailUrl)
                          : "/placeholder-thumb.svg"
                      }
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                    {pct > 0 && (
                      <div className="absolute bottom-0 left-0 right-0 h-1 bg-zinc-800">
                        <div
                          className="h-full bg-red-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1 py-0.5">
                    <Link
                      href={`/watch?id=${item.videoId}`}
                      className="block text-sm sm:text-base font-semibold text-zinc-100 line-clamp-2 group-hover:text-red-400"
                    >
                      {item.title}
                    </Link>
                    <p className="mt-1 text-xs text-zinc-400 truncate">
                      <Link
                        href={`/channel?id=${item.channelId}`}
                        className="hover:text-zinc-200 transition"
                      >
                        {item.channelName}
                      </Link>{" "}
                      • {formatViews(item.views)} views
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Watched {formatRelativeDate(item.watchedAtUtc)}
                      {pct > 0 ? ` • ${pct}% watched` : ""}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => removeItemMutation.mutate(item.videoId)}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400 transition shrink-0"
                  title="Remove from history"
                  aria-label="Remove from history"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear all watch history?"
        description="This will remove all watched videos and saved resume positions from your account."
        confirmLabel="Clear History"
        isLoading={clearAllMutation.isPending}
        onConfirm={() => clearAllMutation.mutate()}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
