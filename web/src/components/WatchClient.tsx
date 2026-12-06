"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Hls from "hls.js";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  Check,
  Clock,
  Maximize2,
  Minimize2,
  Plus,
  Share2,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserPlus,
  UserCheck,
  Send,
  X,
} from "lucide-react";
import { apiFetch, formatRelativeDate, formatViews } from "@/lib/api";
import type {
  CommentDto,
  PlaylistSummaryDto,
  VideoDetailDto,
} from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const PUBLIC_API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface QualityLevel {
  index: number;
  label: string;
}

export function WatchClient({ videoId }: { videoId: number }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const theaterMode = useUiStore((s) => s.theaterMode);
  const toggleTheaterMode = useUiStore((s) => s.toggleTheaterMode);
  const addToast = useUiStore((s) => s.addToast);

  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastSavedHistoryRef = useRef<number>(0);

  const [playbackRate, setPlaybackRate] = useState(1);
  const [commentText, setCommentText] = useState("");
  const [resumeRestored, setResumeRestored] = useState(false);

  const [hlsStatus, setHlsStatus] = useState<string>("None");
  const [hlsManifestUrl, setHlsManifestUrl] = useState<string | null>(null);
  const [qualities, setQualities] = useState<QualityLevel[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const { data: video, isLoading, isError } = useQuery({
    queryKey: ["video", videoId],
    queryFn: () => apiFetch<VideoDetailDto>(`/api/videos/${videoId}`),
  });

  const { data: playlists = [], refetch: refetchPlaylists } = useQuery({
    queryKey: ["playlists"],
    queryFn: () => apiFetch<PlaylistSummaryDto[]>("/api/playlists"),
    enabled: !!user && playlistModalOpen,
  });

  useEffect(() => {
    setResumeRestored(false);
    lastSavedHistoryRef.current = 0;
  }, [videoId]);

  useEffect(() => {
    if (video) {
      setHlsStatus(video.hlsStatus || "None");
      setHlsManifestUrl(video.hlsManifestUrl || null);
    }
  }, [video?.id, video?.hlsStatus, video?.hlsManifestUrl]);

  // Poll HLS status while transcoding in background
  useEffect(() => {
    if (!video || video.isYouTube || hlsStatus !== "Processing") return;

    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{
          status: string;
          hlsManifestUrl: string | null;
        }>(`/api/videos/${video.id}/hls-status`);
        setHlsStatus(res.status);
        setHlsManifestUrl(res.hlsManifestUrl);
      } catch {
        // ignore polling error
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [video?.id, video?.isYouTube, hlsStatus]);

  // Attach hls.js or fallback to HTTP 206 Range Stream
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !video || video.isYouTube) return;

    hlsRef.current?.destroy();
    hlsRef.current = null;
    setQualities([]);
    setSelectedLevel(-1);

    const isHlsReady = hlsStatus === "Ready" && !!hlsManifestUrl;
    const hlsUrl = isHlsReady ? `${PUBLIC_API_URL}${hlsManifestUrl}` : null;
    const fallbackUrl = `${PUBLIC_API_URL}/api/videos/${video.id}/stream`;

    if (hlsUrl && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(hlsUrl);
      hls.attachMedia(el);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        const levels: QualityLevel[] = data.levels.map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `Level ${idx + 1}`,
        }));
        setQualities(levels);
        setSelectedLevel(-1);
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (hlsUrl && el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = hlsUrl;
    } else {
      el.src = fallbackUrl;
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [video?.id, video?.isYouTube, hlsStatus, hlsManifestUrl]);

  // Record initial Watch History entry when logged-in user opens video
  useEffect(() => {
    if (!user || !video) return;
    apiFetch(`/api/history/${video.id}`, {
      method: "POST",
      body: JSON.stringify({
        progressSeconds: video.resumeSeconds || 0,
        durationSeconds: 0,
      }),
    }).catch(() => {});
  }, [user?.id, video?.id]);

  const handleQualityChange = (levelIndex: number) => {
    setSelectedLevel(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  };

  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el || resumeRestored) return;
    const dbPos = video?.resumeSeconds ?? 0;
    const localPos = parseFloat(
      localStorage.getItem(`vidpulse:pos:${videoId}`) || "0"
    );
    const pos = user && dbPos > 2 ? dbPos : localPos;
    if (!Number.isNaN(pos) && pos > 2 && pos < el.duration - 2) {
      el.currentTime = pos;
    }
    el.playbackRate = playbackRate;
    setResumeRestored(true);
  };

  const saveProgressToDb = (force = false) => {
    const el = videoRef.current;
    if (!el || !user) return;
    const now = Date.now();
    if (!force && now - lastSavedHistoryRef.current < 5000) return;
    lastSavedHistoryRef.current = now;
    apiFetch(`/api/history/${videoId}`, {
      method: "POST",
      body: JSON.stringify({
        progressSeconds: el.currentTime || 0,
        durationSeconds: Number.isFinite(el.duration) ? el.duration : 0,
      }),
    }).catch(() => {});
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.currentTime > 2) {
      localStorage.setItem(`vidpulse:pos:${videoId}`, String(el.currentTime));
      saveProgressToDb(false);
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const likeMutation = useMutation({
    mutationFn: (isLike: boolean) =>
      apiFetch<{
        likesCount: number;
        dislikesCount: number;
        isLiked: boolean;
        isDisliked: boolean;
      }>(`/api/videos/${videoId}/like`, {
        method: "POST",
        body: JSON.stringify({ isLike }),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData<VideoDetailDto>(["video", videoId], (old) =>
        old ? { ...old, ...res } : old
      );
    },
    onError: () => addToast("Please sign in to react to videos", "error"),
  });

  const subscribeMutation = useMutation({
    mutationFn: (channelId: number) =>
      apiFetch<{ isSubscribed: boolean; subscribersCount: number }>(
        `/api/channels/${channelId}/subscribe`,
        { method: "POST" }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<VideoDetailDto>(["video", videoId], (old) =>
        old ? { ...old, ...res } : old
      );
      addToast(
        res.isSubscribed ? "Subscribed to channel!" : "Unsubscribed",
        "info"
      );
    },
    onError: () => addToast("Please sign in to subscribe", "error"),
  });

  const watchLaterMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ isInWatchLater: boolean }>(
        `/api/playlists/watch-later/${videoId}`,
        { method: "POST" }
      ),
    onSuccess: (res) => {
      queryClient.setQueryData<VideoDetailDto>(["video", videoId], (old) =>
        old ? { ...old, isInWatchLater: res.isInWatchLater } : old
      );
      queryClient.invalidateQueries({ queryKey: ["playlists"] });
      addToast(
        res.isInWatchLater
          ? "Saved to Watch Later"
          : "Removed from Watch Later",
        "success"
      );
    },
    onError: () => addToast("Please sign in to save videos", "error"),
  });

  const togglePlaylistVideo = async (
    playlistId: number,
    currentlyIn: boolean
  ) => {
    try {
      if (currentlyIn) {
        await apiFetch(`/api/playlists/${playlistId}/videos/${videoId}`, {
          method: "DELETE",
        });
      } else {
        await apiFetch(`/api/playlists/${playlistId}/videos`, {
          method: "POST",
          body: JSON.stringify({ videoId }),
        });
      }
      await refetchPlaylists();
      queryClient.invalidateQueries({ queryKey: ["video", videoId] });
      addToast(
        currentlyIn ? "Removed from playlist" : "Added to playlist",
        "success"
      );
    } catch {
      addToast("Could not update playlist", "error");
    }
  };

  const handleCreateInlinePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (trimmed.length < 2) return;
    try {
      const created = await apiFetch<PlaylistSummaryDto>("/api/playlists", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      await apiFetch(`/api/playlists/${created.id}/videos`, {
        method: "POST",
        body: JSON.stringify({ videoId }),
      });
      setNewPlaylistName("");
      await refetchPlaylists();
      addToast(`Saved to "${created.name}"`, "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Could not create playlist",
        "error"
      );
    }
  };

  const commentMutation = useMutation({
    mutationFn: (content: string) =>
      apiFetch<CommentDto>(`/api/videos/${videoId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content }),
      }),
    onSuccess: (newComment) => {
      setCommentText("");
      queryClient.setQueryData<VideoDetailDto>(["video", videoId], (old) =>
        old ? { ...old, comments: [newComment, ...old.comments] } : old
      );
      addToast("Comment posted", "success");
    },
    onError: () => addToast("Failed to post comment", "error"),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: number) =>
      apiFetch(`/api/comments/${commentId}`, { method: "DELETE" }),
    onSuccess: (_data, commentId) => {
      queryClient.setQueryData<VideoDetailDto>(["video", videoId], (old) =>
        old
          ? { ...old, comments: old.comments.filter((c) => c.id !== commentId) }
          : old
      );
      addToast("Comment deleted", "info");
    },
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      addToast("Video link copied to clipboard!", "success");
    } catch {
      addToast("Copy this URL from your address bar to share", "info");
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="aspect-video w-full animate-pulse rounded-2xl bg-zinc-900" />
      </div>
    );
  }

  if (isError || !video) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-zinc-200">Video not found</p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm text-red-400 hover:underline"
        >
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div
        className={`grid gap-6 ${
          theaterMode ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-3"
        }`}
      >
        {/* Main Player + Info */}
        <div className={theaterMode ? "col-span-1" : "lg:col-span-2"}>
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black border border-zinc-800 shadow-2xl">
            {video.isYouTube && video.embedUrl ? (
              <iframe
                src={video.embedUrl}
                title={video.title}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <video
                ref={videoRef}
                poster={video.thumbnailUrl}
                controls
                playsInline
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={handleTimeUpdate}
                onPause={() => saveProgressToDb(true)}
                className="h-full w-full"
              />
            )}
          </div>

          {/* Player Extra Controls */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <div className="flex flex-wrap items-center gap-2">
              {!video.isYouTube && (
                <>
                  <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
                    <span className="px-1.5 text-zinc-500">Speed:</span>
                    {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <button
                        key={r}
                        onClick={() => handleRateChange(r)}
                        className={`rounded px-2 py-0.5 font-medium transition ${
                          playbackRate === r
                            ? "bg-red-600 text-white"
                            : "hover:bg-zinc-800 text-zinc-300"
                        }`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>

                  {hlsStatus === "Ready" && qualities.length > 0 && (
                    <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-2 py-1">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="font-semibold text-emerald-300">
                        HLS Adaptive
                      </span>
                      <select
                        aria-label="Video quality"
                        value={selectedLevel}
                        onChange={(e) =>
                          handleQualityChange(Number(e.target.value))
                        }
                        className="rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-white border border-zinc-700 focus:outline-none"
                      >
                        <option value={-1}>Auto</option>
                        {qualities.map((q) => (
                          <option key={q.index} value={q.index}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {hlsStatus === "Processing" && (
                    <span className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-2.5 py-1 text-[11px] text-amber-300">
                      Encoding adaptive HLS qualities...
                    </span>
                  )}
                </>
              )}
            </div>

            <button
              onClick={toggleTheaterMode}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800 transition"
            >
              {theaterMode ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  Default view
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  Theater mode
                </>
              )}
            </button>
          </div>

          <h1 className="mt-4 text-xl font-bold text-white leading-snug">
            {video.title}
          </h1>

          {/* Channel + Responsive Action Bar */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-sm font-bold text-white uppercase">
                {video.channelName.slice(0, 2)}
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  {video.channelName}
                </p>
                <p className="text-xs text-zinc-400">
                  {video.subscribersCount} subscribers
                </p>
              </div>
              {!video.isChannelOwner && (
                <button
                  onClick={() => subscribeMutation.mutate(video.channelId)}
                  disabled={subscribeMutation.isPending}
                  className={`ml-2 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    video.isSubscribed
                      ? "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                      : "bg-white text-zinc-950 hover:bg-zinc-200"
                  }`}
                >
                  {video.isSubscribed ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      Subscribed
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      Subscribe
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 overflow-hidden">
                <button
                  onClick={() => likeMutation.mutate(true)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium transition ${
                    video.isLiked
                      ? "bg-red-600/20 text-red-400"
                      : "text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span>{video.likesCount}</span>
                </button>
                <div className="h-4 w-px bg-zinc-800" />
                <button
                  onClick={() => likeMutation.mutate(false)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium transition ${
                    video.isDisliked
                      ? "bg-zinc-700 text-white"
                      : "text-zinc-300 hover:bg-zinc-800"
                  }`}
                >
                  <ThumbsDown className="w-4 h-4" />
                  <span>{video.dislikesCount}</span>
                </button>
              </div>

              <button
                onClick={() => watchLaterMutation.mutate()}
                disabled={watchLaterMutation.isPending}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  video.isInWatchLater
                    ? "border-red-500/40 bg-red-600/20 text-red-300"
                    : "border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                }`}
              >
                <Clock className="w-4 h-4" />
                {video.isInWatchLater ? "In Watch Later" : "Watch Later"}
              </button>

              <button
                onClick={() => {
                  if (!user) {
                    addToast("Please sign in to save to playlists", "error");
                    return;
                  }
                  setPlaylistModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                <Bookmark className="w-4 h-4" />
                Save
              </button>

              <button
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>
            </div>
          </div>

          {/* Save to Playlist Modal */}
          {playlistModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
              <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Save to playlist
                  </h3>
                  <button
                    onClick={() => setPlaylistModalOpen(false)}
                    className="rounded-lg p-1 text-zinc-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="max-h-56 space-y-1.5 overflow-y-auto">
                  {playlists.map((p) => {
                    const included = p.videoIds.includes(videoId);
                    return (
                      <button
                        key={p.id}
                        onClick={() => togglePlaylistVideo(p.id, included)}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm text-zinc-200 hover:bg-zinc-900 transition"
                      >
                        <span className="truncate">{p.name}</span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded border ${
                            included
                              ? "border-red-500 bg-red-600 text-white"
                              : "border-zinc-700"
                          }`}
                        >
                          {included && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleCreateInlinePlaylist}
                  className="mt-4 flex gap-2 border-t border-zinc-800 pt-3"
                >
                  <input
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="New playlist name..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-red-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Description */}
          <div className="mt-4 rounded-xl bg-zinc-900/70 border border-zinc-800/80 p-4 text-sm">
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-400">
              <span>{formatViews(video.views)} views</span>
              <span>•</span>
              <span>{formatRelativeDate(video.createdAt)}</span>
              <span>•</span>
              <span className="rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">
                {video.categoryName}
              </span>
            </div>
            <p className="whitespace-pre-wrap text-zinc-200 leading-relaxed">
              {video.description || "No description provided."}
            </p>
          </div>

          {/* Comments */}
          <section className="mt-6">
            <h2 className="text-base font-semibold text-white mb-4">
              {video.comments.length} Comments
            </h2>

            {user ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!commentText.trim()) return;
                  commentMutation.mutate(commentText.trim());
                }}
                className="mb-6 flex gap-2"
              >
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a comment..."
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-red-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={commentMutation.isPending || !commentText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50 transition"
                >
                  <Send className="w-4 h-4" />
                  Post
                </button>
              </form>
            ) : (
              <p className="mb-6 text-xs text-zinc-400">
                <Link href="/login" className="text-red-400 hover:underline">
                  Sign in
                </Link>{" "}
                to leave a comment.
              </p>
            )}

            <div className="space-y-4">
              {video.comments.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-zinc-900 bg-zinc-950/60 p-3.5"
                >
                  <div className="flex gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold text-zinc-200 uppercase">
                      {c.authorName.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-zinc-200">
                          {c.authorName}
                        </span>
                        <span className="text-zinc-500">
                          {formatRelativeDate(c.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-zinc-300 break-words">
                        {c.content}
                      </p>
                    </div>
                  </div>
                  {(user?.id === c.appUserId ||
                    user?.roles?.includes("Admin")) && (
                    <button
                      onClick={() => deleteCommentMutation.mutate(c.id)}
                      className="text-zinc-500 hover:text-red-400 transition p-1"
                      title="Delete comment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Related Videos */}
        <aside className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">
            Up Next
          </h3>
          {video.relatedVideos.map((rel) => (
            <Link
              key={rel.id}
              href={`/watch/${rel.id}`}
              className="group flex gap-3 rounded-xl p-1.5 hover:bg-zinc-900/80 transition"
            >
              <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-zinc-900 border border-zinc-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={rel.thumbnailUrl}
                  alt={rel.title}
                  className="h-full w-full object-cover group-hover:scale-105 transition"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-100 line-clamp-2 group-hover:text-red-400">
                  {rel.title}
                </p>
                <p className="mt-1 text-xs text-zinc-400 truncate">
                  {rel.channelName}
                </p>
                <p className="text-xs text-zinc-500">
                  {formatViews(rel.views)} views
                </p>
              </div>
            </Link>
          ))}
        </aside>
      </div>
    </div>
  );
}
