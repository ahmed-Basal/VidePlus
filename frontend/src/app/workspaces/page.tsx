"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  BookOpen,
  Film,
  HardDrive,
  Loader2,
  Lock,
  Plus,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { WorkspaceSummaryDto } from "@/lib/types";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export default function WorkspacesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [allowedDomain, setAllowedDomain] = useState("");
  const [planTier, setPlanTier] = useState("Free");

  const {
    data: workspaces = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["workspaces"],
    queryFn: () => apiFetch<WorkspaceSummaryDto[]>("/api/workspaces"),
    enabled: !!user,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<WorkspaceSummaryDto>("/api/workspaces", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          allowedEmailDomain: allowedDomain.trim() || null,
          planTier,
        }),
      }),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setCreateOpen(false);
      setName("");
      setDescription("");
      setAllowedDomain("");
      addToast(`Workspace "${created.name}" created!`, "success");
      router.push(`/workspace?id=${created.id}`);
    },
    onError: (err) => {
      addToast(err instanceof Error ? err.message : "Failed to create workspace", "error");
    },
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Lock className="mx-auto h-10 w-10 text-zinc-500" />
        <h1 className="mt-4 text-xl font-bold text-white">Private Workspaces</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to access your private learning academies, team training hubs, and course progress.
        </p>
        <Link
          href="/login?next=/workspaces"
          className="mt-5 inline-block rounded-full bg-red-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-red-500"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-white">
            <Building2 className="h-6 w-6 text-sky-400" />
            Private Workspaces &amp; Academies
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Tenant-isolated video hosting, signed playback URLs, storage quotas, and learner completion tracking.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen(!createOpen)}
          className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-500 transition"
        >
          <Plus className="h-4 w-4" />
          New Workspace
        </button>
      </div>

      {createOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 space-y-4"
        >
          <h2 className="text-lg font-semibold text-white">Create Private Workspace</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ws-name" className="block text-xs font-medium text-zinc-300 mb-1">
                Workspace Name *
              </label>
              <input
                id="ws-name"
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Acme Engineering Onboarding"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ws-domain" className="block text-xs font-medium text-zinc-300 mb-1">
                Allowed Email Domain (optional)
              </label>
              <input
                id="ws-domain"
                type="text"
                value={allowedDomain}
                onChange={(e) => setAllowedDomain(e.target.value)}
                placeholder="e.g. company.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ws-desc" className="block text-xs font-medium text-zinc-300 mb-1">
                Description
              </label>
              <input
                id="ws-desc"
                type="text"
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Internal training videos & compliance courses"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="ws-plan" className="block text-xs font-medium text-zinc-300 mb-1">
                Plan Tier
              </label>
              <select
                id="ws-plan"
                value={planTier}
                onChange={(e) => setPlanTier(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
              >
                <option value="Free">Free (500 MB Quota)</option>
                <option value="Team">Team (2 GB Quota)</option>
                <option value="Academy">Academy (10 GB Quota)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Workspace
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-zinc-900" />
          ))}
        </div>
      ) : isError ? (
        <div className="mt-10 rounded-2xl border border-red-900/50 bg-red-950/20 p-6 text-center">
          <p className="text-sm text-red-300">Could not load workspaces.</p>
          <button
            onClick={() => refetch()}
            className="mt-3 rounded-lg bg-zinc-800 px-4 py-1.5 text-xs text-white hover:bg-zinc-700"
          >
            Retry
          </button>
        </div>
      ) : workspaces.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-zinc-600" />
          <h2 className="mt-3 text-lg font-semibold text-white">No workspaces yet</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Create your first private workspace or accept an invite link from your team.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => {
            const pct =
              ws.storageQuotaBytes > 0
                ? Math.min(100, Math.round((ws.usedStorageBytes / ws.storageQuotaBytes) * 100))
                : 0;
            return (
              <Link
                key={ws.id}
                href={`/workspace?id=${ws.id}`}
                className="group flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 hover:border-sky-500/60 hover:bg-zinc-900 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-white group-hover:text-sky-400 transition line-clamp-1">
                      {ws.name}
                    </h2>
                    <span className="shrink-0 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                      {ws.role}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400 line-clamp-2 min-h-[2rem]">
                    {ws.description || "Private team & course workspace."}
                  </p>
                  <div className="mt-4 flex items-center gap-4 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {ws.memberCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Film className="h-3.5 w-3.5" />
                      {ws.videoCount} lessons
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" />
                      {ws.courseCount} courses
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-zinc-800/80">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <HardDrive className="h-3 w-3" />
                      {formatBytes(ws.usedStorageBytes)} / {formatBytes(ws.storageQuotaBytes)}
                    </span>
                    <span>{ws.planTier}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
