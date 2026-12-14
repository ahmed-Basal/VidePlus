"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, UploadCloud } from "lucide-react";
import { apiFetch, uploadWithProgress } from "@/lib/api";
import type { CategoryDto, VideoDetailDto, WorkspaceSummaryDto } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

const videoSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(150),
  description: z.string().max(4000).optional(),
  categoryId: z.coerce.number().int().positive("Select a category"),
  videoUrl: z.string().min(1, "Provide a YouTube URL or upload a video file"),
  thumbnailUrl: z.string().optional(),
  visibility: z.enum(["Public", "WorkspaceOnly", "Unlisted"]).optional(),
  workspaceId: z.coerce.number().int().optional(),
  fileSizeBytes: z.coerce.number().optional(),
  publishAtUtc: z.string().optional(),
});

type VideoFormValues = z.infer<typeof videoSchema>;

export function VideoForm({ editVideoId }: { editVideoId?: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const addToast = useUiStore((s) => s.addToast);

  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [imageProgress, setImageProgress] = useState<number | null>(null);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<CategoryDto[]>("/api/categories"),
  });

  const { data: workspaces = [] } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => apiFetch<WorkspaceSummaryDto[]>("/api/workspaces"),
    enabled: !!user,
  });

  const manageableWorkspaces = workspaces.filter(
    (w) => w.role === "Owner" || w.role === "Instructor"
  );

  const {
    data: existing,
    isLoading: existingLoading,
    isError: existingError,
  } = useQuery({
    queryKey: ["video", editVideoId],
    queryFn: () => apiFetch<VideoDetailDto>(`/api/videos/${editVideoId}`),
    enabled: !!editVideoId,
  });

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VideoFormValues>({
    resolver: zodResolver(videoSchema),
    defaultValues: {
      title: "",
      description: "",
      categoryId: 0,
      videoUrl: "",
      thumbnailUrl: "",
      visibility: "Public",
      workspaceId: undefined,
      fileSizeBytes: 0,
    },
  });

  const visibility = watch("visibility") || "Public";
  const selectedWorkspaceId = watch("workspaceId");

  useEffect(() => {
    if (existing) {
      reset({
        title: existing.title,
        description: existing.description || "",
        categoryId: existing.categoryId,
        videoUrl: existing.videoUrl,
        thumbnailUrl: existing.thumbnailUrl || "",
        visibility:
          (existing.visibility as "Public" | "WorkspaceOnly" | "Unlisted") ||
          "Public",
        workspaceId: existing.workspaceId ?? undefined,
      });
    } else {
      if (categories.length > 0 && !getValues("categoryId")) {
        setValue("categoryId", categories[0].id);
      }
      if (typeof window !== "undefined") {
        const wsParam = Number(
          new URLSearchParams(window.location.search).get("workspaceId")
        );
        if (Number.isInteger(wsParam) && wsParam > 0) {
          setValue("visibility", "WorkspaceOnly");
          setValue("workspaceId", wsParam);
        }
      }
    }
  }, [existing, categories, reset, setValue, getValues]);

  const handleFileUpload = async (
    kind: "video" | "image",
    file: File | undefined
  ) => {
    if (!file) return;
    const setProgress = kind === "video" ? setVideoProgress : setImageProgress;
    try {
      setProgress(0);
      const wsId =
        kind === "video" && visibility === "WorkspaceOnly" && selectedWorkspaceId
          ? Number(selectedWorkspaceId)
          : undefined;
      const res = await uploadWithProgress(
        kind,
        file,
        (pct) => setProgress(pct),
        wsId ? { workspaceId: wsId } : undefined
      );
      if (kind === "video") {
        setValue("videoUrl", res.url, { shouldValidate: true });
        if (res.fileSizeBytes) setValue("fileSizeBytes", res.fileSizeBytes);
      } else {
        setValue("thumbnailUrl", res.url, { shouldValidate: true });
      }
      addToast(`${kind === "video" ? "Video" : "Thumbnail"} uploaded!`, "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Upload failed",
        "error"
      );
    } finally {
      setProgress(null);
    }
  };

  const onSubmit = async (values: VideoFormValues) => {
    const payload = {
      ...values,
      workspaceId:
        values.visibility === "WorkspaceOnly" && values.workspaceId
          ? Number(values.workspaceId)
          : null,
      publishAtUtc:
        values.visibility === "WorkspaceOnly" && values.publishAtUtc
          ? new Date(values.publishAtUtc).toISOString()
          : null,
    };
    try {
      if (editVideoId) {
        await apiFetch(`/api/videos/${editVideoId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["video", editVideoId] }),
          queryClient.invalidateQueries({ queryKey: ["videos"] }),
          queryClient.invalidateQueries({ queryKey: ["channel", "me"] }),
          queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
        ]);
        addToast("Video updated!", "success");
        router.push(`/watch?id=${editVideoId}`);
      } else {
        const created = await apiFetch<{ id: number }>("/api/videos", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["videos"] }),
          queryClient.invalidateQueries({ queryKey: ["channel", "me"] }),
          queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
        ]);
        addToast("Video published!", "success");
        router.push(`/watch?id=${created.id}`);
      }
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Failed to save video",
        "error"
      );
    }
  };

  if (editVideoId && existingLoading) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center text-sm text-zinc-400">
        Loading video details...
      </div>
    );
  }

  if (editVideoId && (existingError || !existing)) {
    return (
      <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center text-sm text-red-300">
        Could not load this video for editing.
      </div>
    );
  }

  if (
    editVideoId &&
    existing &&
    !existing.isChannelOwner &&
    !user?.roles?.includes("Admin")
  ) {
    return (
      <div className="rounded-2xl border border-amber-800/50 bg-amber-950/20 p-8 text-center text-sm text-amber-200">
        You do not have permission to edit this video.
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
    >
      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Video Title
        </label>
        <input
          {...register("title")}
          placeholder="How to build Vertical Slices in .NET 10"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
        />
        {errors.title && (
          <p className="mt-1 text-xs text-red-400">{errors.title.message}</p>
        )}
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Category
        </label>
        <select
          {...register("categoryId")}
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
        >
          <option value={0}>Select category...</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.categoryId && (
          <p className="mt-1 text-xs text-red-400">
            {errors.categoryId.message}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="video-visibility" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Visibility
          </label>
          <select
            id="video-visibility"
            {...register("visibility")}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
          >
            <option value="Public">Public (Home Feed &amp; Search)</option>
            <option value="Unlisted">Unlisted (Direct Link Only)</option>
            <option value="WorkspaceOnly">Private Workspace (Members Only)</option>
          </select>
        </div>

        {visibility === "WorkspaceOnly" && (
          <div>
            <label htmlFor="video-workspace" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Target Private Workspace
            </label>
            <select
              id="video-workspace"
              {...register("workspaceId")}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
            >
              <option value="">Select workspace...</option>
              {manageableWorkspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.role})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {visibility === "WorkspaceOnly" && (
        <div>
          <label htmlFor="video-publish-at" className="mb-1.5 block text-xs font-medium text-zinc-300">
            Schedule Release (optional — leave empty to publish immediately)
          </label>
          <input
            id="video-publish-at"
            type="datetime-local"
            {...register("publishAtUtc")}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-sky-500 focus:outline-none"
          />
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Video URL (YouTube link or upload MP4/WebM below)
        </label>
        <input
          {...register("videoUrl")}
          placeholder="https://www.youtube.com/watch?v=..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
        />
        {errors.videoUrl && (
          <p className="mt-1 text-xs text-red-400">{errors.videoUrl.message}</p>
        )}

        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
          <UploadCloud className="w-4 h-4 text-red-400" />
          {videoProgress !== null
            ? `Uploading video... ${videoProgress}%`
            : "Or upload video file"}
          <input
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => handleFileUpload("video", e.target.files?.[0])}
          />
        </label>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Thumbnail URL (optional for YouTube)
        </label>
        <input
          {...register("thumbnailUrl")}
          placeholder="https://..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
        />
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
          <UploadCloud className="w-4 h-4 text-sky-400" />
          {imageProgress !== null
            ? `Uploading image... ${imageProgress}%`
            : "Upload custom thumbnail"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFileUpload("image", e.target.files?.[0])}
          />
        </label>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-300">
          Description
        </label>
        <textarea
          rows={4}
          {...register("description")}
          placeholder="Describe your video..."
          className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
        />
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={isSubmitting || videoProgress !== null || imageProgress !== null}
          className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition"
        >
          {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {editVideoId ? "Update Video" : "Publish Video"}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-xl border border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
