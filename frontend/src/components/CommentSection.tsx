"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Heart,
  MessageSquare,
  Pin,
  Send,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { apiFetch, formatRelativeDate, resolveApiUrl } from "@/lib/api";
import type {
  CommentDto,
  CommentsPageResponse,
  RepliesPageResponse,
} from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

interface CommentSectionProps {
  videoId: number;
  isChannelOwner: boolean;
  initialCount?: number;
}

export function CommentSection({
  videoId,
  isChannelOwner,
  initialCount = 0,
}: CommentSectionProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const addToast = useUiStore((s) => s.addToast);

  const [sort, setSort] = useState<"top" | "newest">("top");
  const [page, setPage] = useState(1);
  const [loadedComments, setLoadedComments] = useState<CommentDto[]>([]);
  const [commentText, setCommentText] = useState("");

  // Reply composer & expanded replies state
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [expandedReplies, setExpandedReplies] = useState<Record<number, boolean>>({});
  const [repliesByParent, setRepliesByParent] = useState<Record<number, CommentDto[]>>({});
  const [repliesLoading, setRepliesLoading] = useState<Record<number, boolean>>({});

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  const isModeratorOrAdmin =
    (user?.roles?.includes("Admin") || user?.roles?.includes("Moderator")) ?? false;

  useEffect(() => {
    setPage(1);
    setLoadedComments([]);
    setExpandedReplies({});
    setRepliesByParent({});
    setReplyingToId(null);
    setEditingId(null);
  }, [videoId, sort]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["comments", videoId, { sort, page }],
    queryFn: () =>
      apiFetch<CommentsPageResponse>(
        `/api/videos/${videoId}/comments?sort=${sort}&page=${page}&pageSize=15`
      ),
  });

  useEffect(() => {
    if (!data?.items) return;
    if (page === 1) {
      setLoadedComments(data.items);
    } else {
      setLoadedComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...data.items.filter((c) => !seen.has(c.id))];
      });
    }
  }, [data, page]);

  const totalCommentsCount = data?.totalCommentsCount ?? initialCount;
  const totalPages = data?.totalPages ?? 1;

  const refreshRootComments = async () => {
    setPage(1);
    await queryClient.invalidateQueries({ queryKey: ["comments", videoId] });
  };

  const loadReplies = async (parentId: number) => {
    setRepliesLoading((prev) => ({ ...prev, [parentId]: true }));
    try {
      const res = await apiFetch<RepliesPageResponse>(
        `/api/comments/${parentId}/replies?page=1&pageSize=50`
      );
      setRepliesByParent((prev) => ({ ...prev, [parentId]: res.items }));
    } catch {
      addToast("Could not load replies", "error");
    } finally {
      setRepliesLoading((prev) => ({ ...prev, [parentId]: false }));
    }
  };

  const toggleExpandReplies = async (parentId: number) => {
    const nextOpen = !expandedReplies[parentId];
    setExpandedReplies((prev) => ({ ...prev, [parentId]: nextOpen }));
    if (nextOpen && !repliesByParent[parentId]) {
      await loadReplies(parentId);
    }
  };

  const createCommentMutation = useMutation({
    mutationFn: (payload: { content: string; parentCommentId?: number }) =>
      apiFetch<CommentDto>(`/api/videos/${videoId}/comments`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: async (created, vars) => {
      if (vars.parentCommentId) {
        setReplyText("");
        setReplyingToId(null);
        setExpandedReplies((prev) => ({ ...prev, [vars.parentCommentId!]: true }));
        await loadReplies(vars.parentCommentId);
        setLoadedComments((prev) =>
          prev.map((c) =>
            c.id === vars.parentCommentId
              ? { ...c, replyCount: (c.replyCount ?? 0) + 1 }
              : c
          )
        );
        queryClient.invalidateQueries({ queryKey: ["comments", videoId] });
        addToast("Reply posted", "success");
      } else {
        setCommentText("");
        setLoadedComments((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
        await refreshRootComments();
        addToast("Comment posted", "success");
      }
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Could not post comment",
        "error"
      ),
  });

  const editCommentMutation = useMutation({
    mutationFn: ({ id, content }: { id: number; content: string; parentId?: number | null }) =>
      apiFetch<CommentDto>(`/api/comments/${id}`, {
        method: "PUT",
        body: JSON.stringify({ content }),
      }),
    onSuccess: (updated, vars) => {
      setEditingId(null);
      setEditText("");
      if (vars.parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [vars.parentId!]: (prev[vars.parentId!] ?? []).map((r) =>
            r.id === updated.id ? updated : r
          ),
        }));
      } else {
        setLoadedComments((prev) =>
          prev.map((c) => (c.id === updated.id ? updated : c))
        );
      }
      addToast("Comment updated", "success");
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Could not edit comment",
        "error"
      ),
  });

  const likeCommentMutation = useMutation({
    mutationFn: ({ id }: { id: number; parentId?: number | null }) =>
      apiFetch<{ likesCount: number; isLiked: boolean }>(
        `/api/comments/${id}/like`,
        { method: "POST" }
      ),
    onSuccess: (res, vars) => {
      if (vars.parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [vars.parentId!]: (prev[vars.parentId!] ?? []).map((r) =>
            r.id === vars.id
              ? { ...r, likesCount: res.likesCount, isLiked: res.isLiked }
              : r
          ),
        }));
      } else {
        setLoadedComments((prev) =>
          prev.map((c) =>
            c.id === vars.id
              ? { ...c, likesCount: res.likesCount, isLiked: res.isLiked }
              : c
          )
        );
      }
    },
    onError: () => addToast("Please sign in to like comments", "error"),
  });

  const pinCommentMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<{ id: number; isPinned: boolean }>(`/api/comments/${id}/pin`, {
        method: "POST",
      }),
    onSuccess: async (res) => {
      await refreshRootComments();
      addToast(res.isPinned ? "Comment pinned to top" : "Comment unpinned", "info");
    },
    onError: (err) =>
      addToast(err instanceof Error ? err.message : "Could not update pin", "error"),
  });

  const heartCommentMutation = useMutation({
    mutationFn: ({ id }: { id: number; parentId?: number | null }) =>
      apiFetch<{ id: number; isCreatorHearted: boolean }>(
        `/api/comments/${id}/heart`,
        { method: "POST" }
      ),
    onSuccess: (res, vars) => {
      if (vars.parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [vars.parentId!]: (prev[vars.parentId!] ?? []).map((r) =>
            r.id === vars.id
              ? { ...r, isCreatorHearted: res.isCreatorHearted }
              : r
          ),
        }));
      } else {
        setLoadedComments((prev) =>
          prev.map((c) =>
            c.id === vars.id
              ? { ...c, isCreatorHearted: res.isCreatorHearted }
              : c
          )
        );
      }
      addToast(
        res.isCreatorHearted ? "Creator heart added" : "Creator heart removed",
        "info"
      );
    },
    onError: (err) =>
      addToast(err instanceof Error ? err.message : "Could not update heart", "error"),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: ({ id }: { id: number; parentId?: number | null }) =>
      apiFetch(`/api/comments/${id}`, { method: "DELETE" }),
    onSuccess: async (_res, vars) => {
      if (vars.parentId) {
        setRepliesByParent((prev) => ({
          ...prev,
          [vars.parentId!]: (prev[vars.parentId!] ?? []).filter(
            (r) => r.id !== vars.id
          ),
        }));
        setLoadedComments((prev) =>
          prev.map((c) =>
            c.id === vars.parentId
              ? { ...c, replyCount: Math.max(0, (c.replyCount ?? 1) - 1) }
              : c
          )
        );
        queryClient.invalidateQueries({ queryKey: ["comments", videoId] });
      } else {
        setLoadedComments((prev) => prev.filter((c) => c.id !== vars.id));
        await refreshRootComments();
      }
      addToast("Comment deleted", "info");
    },
    onError: () => addToast("Could not delete comment", "error"),
  });

  const renderCommentCard = (c: CommentDto, parentId: number | null) => {
    const isAuthor = user?.id === c.appUserId;
    const canDelete = isAuthor || isChannelOwner || isModeratorOrAdmin;
    const isEditing = editingId === c.id;

    return (
      <div
        key={c.id}
        className={`rounded-xl border p-3.5 ${
          c.isPinned
            ? "border-red-500/40 bg-red-950/10"
            : "border-zinc-900 bg-zinc-950/60"
        }`}
      >
        {c.isPinned && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-red-600/15 px-2.5 py-0.5 text-[11px] font-semibold text-red-400">
            <Pin className="w-3 h-3" />
            Pinned by Creator
          </div>
        )}

        <div className="flex items-start justify-between gap-3">
          <div className="flex gap-3 min-w-0 flex-1">
            {c.authorAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveApiUrl(c.authorAvatarUrl)}
                alt={c.authorName}
                className="h-8 w-8 shrink-0 rounded-full object-cover border border-zinc-800 bg-zinc-900"
              />
            ) : (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-xs font-bold text-zinc-200 uppercase">
                {c.authorName.slice(0, 2)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-zinc-200">{c.authorName}</span>
                <span className="text-zinc-500">
                  {formatRelativeDate(c.createdAt)}
                </span>
                {c.updatedAtUtc && (
                  <span className="text-[11px] text-zinc-500">(edited)</span>
                )}
                {c.isCreatorHearted && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-400"
                    title="Loved by Creator"
                  >
                    <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                    Creator
                  </span>
                )}
              </div>

              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!editText.trim()) return;
                    editCommentMutation.mutate({
                      id: c.id,
                      content: editText.trim(),
                      parentId,
                    });
                  }}
                  className="mt-2 space-y-2"
                >
                  <input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-white focus:border-red-500 focus:outline-none"
                    autoFocus
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={editCommentMutation.isPending || !editText.trim()}
                      className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null);
                        setEditText("");
                      }}
                      className="rounded-lg border border-zinc-700 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <p className="mt-1 text-sm text-zinc-300 break-words whitespace-pre-wrap">
                  {c.content}
                </p>
              )}

              {/* Comment action bar */}
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                <button
                  onClick={() =>
                    likeCommentMutation.mutate({ id: c.id, parentId })
                  }
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                    c.isLiked
                      ? "text-red-400 bg-red-600/15"
                      : "hover:text-white hover:bg-zinc-800"
                  }`}
                  aria-label="Like comment"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>{c.likesCount ?? 0}</span>
                </button>

                {user && (
                  <button
                    onClick={() => {
                      const targetRootId = parentId ?? c.id;
                      setReplyingToId(
                        replyingToId === targetRootId ? null : targetRootId
                      );
                      setReplyText("");
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-zinc-800 hover:text-white transition"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Reply
                  </button>
                )}

                {isChannelOwner && (
                  <button
                    onClick={() =>
                      heartCommentMutation.mutate({ id: c.id, parentId })
                    }
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                      c.isCreatorHearted
                        ? "text-rose-400 bg-rose-500/15"
                        : "hover:text-rose-400 hover:bg-zinc-800"
                    }`}
                    title="Creator heart"
                    aria-label="Toggle creator heart"
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        c.isCreatorHearted ? "fill-rose-500" : ""
                      }`}
                    />
                    Heart
                  </button>
                )}

                {isChannelOwner && parentId === null && (
                  <button
                    onClick={() => pinCommentMutation.mutate(c.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition ${
                      c.isPinned
                        ? "text-red-400 bg-red-600/15"
                        : "hover:text-white hover:bg-zinc-800"
                    }`}
                    title={c.isPinned ? "Unpin comment" : "Pin comment"}
                    aria-label={c.isPinned ? "Unpin comment" : "Pin comment"}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    {c.isPinned ? "Unpin" : "Pin"}
                  </button>
                )}

                {isAuthor && !isEditing && (
                  <button
                    onClick={() => {
                      setEditingId(c.id);
                      setEditText(c.content);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-zinc-800 hover:text-white transition"
                    aria-label="Edit comment"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                )}
              </div>
            </div>
          </div>

          {canDelete && (
            <button
              onClick={() => deleteCommentMutation.mutate({ id: c.id, parentId })}
              className="text-zinc-500 hover:text-red-400 transition p-1 shrink-0"
              title="Delete comment"
              aria-label="Delete comment"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Reply Composer (root comments) */}
        {parentId === null && replyingToId === c.id && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!replyText.trim()) return;
              createCommentMutation.mutate({
                content: replyText.trim(),
                parentCommentId: c.id,
              });
            }}
            className="mt-3 ml-11 flex gap-2"
          >
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${c.authorName}...`}
              className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-red-500 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              disabled={createCommentMutation.isPending || !replyText.trim()}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              Reply
            </button>
            <button
              type="button"
              onClick={() => setReplyingToId(null)}
              className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Expandable Replies Toggle & List */}
        {parentId === null && (c.replyCount ?? 0) > 0 && (
          <div className="mt-3 ml-11">
            <button
              onClick={() => toggleExpandReplies(c.id)}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-red-400 hover:bg-red-600/10 transition"
            >
              {expandedReplies[c.id] ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              {expandedReplies[c.id] ? "Hide" : "View"} {c.replyCount}{" "}
              {c.replyCount === 1 ? "reply" : "replies"}
            </button>

            {expandedReplies[c.id] && (
              <div className="mt-2.5 space-y-2.5 border-l border-zinc-800 pl-3.5">
                {repliesLoading[c.id] ? (
                  <p className="text-xs text-zinc-500">Loading replies...</p>
                ) : (
                  (repliesByParent[c.id] ?? []).map((reply) =>
                    renderCommentCard(reply, c.id)
                  )
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-white">
          {totalCommentsCount} {totalCommentsCount === 1 ? "Comment" : "Comments"}
        </h2>

        <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs">
          <button
            onClick={() => setSort("top")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              sort === "top"
                ? "bg-red-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Top
          </button>
          <button
            onClick={() => setSort("newest")}
            className={`rounded-md px-3 py-1 font-medium transition ${
              sort === "newest"
                ? "bg-red-600 text-white"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Newest
          </button>
        </div>
      </div>

      {user ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentText.trim()) return;
            createCommentMutation.mutate({ content: commentText.trim() });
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
            disabled={createCommentMutation.isPending || !commentText.trim()}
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
          to leave a comment or reply.
        </p>
      )}

      {isLoading && page === 1 ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-zinc-900" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-900/50 bg-red-950/20 p-5 text-center">
          <p className="text-xs text-red-300">Could not load comments.</p>
          <button
            onClick={() => refetch()}
            className="mt-2 rounded-full bg-red-600 px-4 py-1 text-xs font-semibold text-white hover:bg-red-500"
          >
            Retry
          </button>
        </div>
      ) : loadedComments.length === 0 ? (
        <p className="rounded-xl border border-zinc-900 bg-zinc-950/40 py-8 text-center text-xs text-zinc-500">
          No comments yet. Be the first to share your thoughts!
        </p>
      ) : (
        <div className="space-y-4">
          {loadedComments.map((c) => renderCommentCard(c, null))}

          {page < totalPages && (
            <div className="pt-2 text-center">
              <button
                onClick={() => setPage((p) => p + 1)}
                className="rounded-full border border-zinc-800 bg-zinc-900 px-5 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 transition"
              >
                Load more comments
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
