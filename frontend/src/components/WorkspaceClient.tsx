"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Film,
  HardDrive,
  History,
  Loader2,
  Lock,
  Plus,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { apiFetch, downloadAuthenticatedCsv, formatRelativeDate, resolveApiUrl } from "@/lib/api";
import type {
  BillingCheckoutResponse,
  CourseCertificateDto,
  CourseProgressReportDto,
  PlanCatalogItemDto,
  WorkspaceAuditLogDto,
  WorkspaceDetailDto,
  WorkspaceInviteDto,
  WorkspaceMemberDto,
} from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

type TabId = "lessons" | "courses" | "members" | "billing" | "audit" | "settings";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

export function WorkspaceClient({ workspaceId }: { workspaceId: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<TabId>("lessons");
  const [courseName, setCourseName] = useState("");
  const [courseDesc, setCourseDesc] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [lessonToAdd, setLessonToAdd] = useState<Record<number, number>>({});

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Learner");
  const [inviteMaxUses, setInviteMaxUses] = useState(5);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);

  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editDomain, setEditDomain] = useState("");
  const [editBrandColor, setEditBrandColor] = useState("#0ea5e9");
  const [editBrandLogo, setEditBrandLogo] = useState("");
  const [editEmbedDomains, setEditEmbedDomains] = useState("");
  const [deleteWsOpen, setDeleteWsOpen] = useState(false);

  const {
    data: ws,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["workspace", workspaceId],
    queryFn: async () => {
      const data = await apiFetch<WorkspaceDetailDto>(`/api/workspaces/${workspaceId}`);
      setEditName(data.name);
      setEditDesc(data.description || "");
      setEditDomain(data.allowedEmailDomain || "");
      setEditBrandColor(data.brandPrimaryColor || "#0ea5e9");
      setEditBrandLogo(data.brandLogoUrl || "");
      setEditEmbedDomains(data.allowedEmbedDomains || "");
      if (data.courses.length > 0 && !selectedCourseId) {
        setSelectedCourseId(data.courses[0].id);
      }
      return data;
    },
    enabled: !!user,
  });

  const canManage = ws?.role === "Owner" || ws?.role === "Instructor";
  const isOwner = ws?.role === "Owner";

  const { data: plans = [] } = useQuery({
    queryKey: ["billing", "plans"],
    queryFn: () => apiFetch<PlanCatalogItemDto[]>("/api/billing/plans"),
    enabled: !!user && tab === "billing",
  });

  const { data: auditLogsData } = useQuery({
    queryKey: ["workspace", workspaceId, "audit-logs"],
    queryFn: () =>
      apiFetch<{ items: WorkspaceAuditLogDto[]; totalCount: number }>(
        `/api/workspaces/${workspaceId}/audit-logs?page=1&pageSize=30`
      ),
    enabled: !!user && !!canManage && tab === "audit",
  });

  const { data: members = [] } = useQuery({
    queryKey: ["workspace", workspaceId, "members"],
    queryFn: () => apiFetch<WorkspaceMemberDto[]>(`/api/workspaces/${workspaceId}/members`),
    enabled: !!user && !!canManage && tab === "members",
  });

  const { data: invites = [] } = useQuery({
    queryKey: ["workspace", workspaceId, "invites"],
    queryFn: () => apiFetch<WorkspaceInviteDto[]>(`/api/workspaces/${workspaceId}/invites`),
    enabled: !!user && !!canManage && tab === "members",
  });

  const activeCourseId = selectedCourseId ?? ws?.courses[0]?.id ?? null;

  const { data: progressReport } = useQuery({
    queryKey: ["workspace", workspaceId, "course-progress", activeCourseId],
    queryFn: () =>
      apiFetch<CourseProgressReportDto>(
        `/api/workspaces/${workspaceId}/courses/${activeCourseId}/progress`
      ),
    enabled: !!user && !!canManage && tab === "courses" && !!activeCourseId,
  });

  const createCourseMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: number }>(`/api/workspaces/${workspaceId}/courses`, {
        method: "POST",
        body: JSON.stringify({ name: courseName.trim(), description: courseDesc.trim() || null }),
      }),
    onSuccess: async (created) => {
      setCourseName("");
      setCourseDesc("");
      setSelectedCourseId(created.id);
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      addToast("Course created!", "success");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Failed to create course", "error"),
  });

  const addLessonMutation = useMutation({
    mutationFn: ({ courseId, videoId }: { courseId: number; videoId: number }) =>
      apiFetch(`/api/workspaces/${workspaceId}/courses/${courseId}/videos`, {
        method: "POST",
        body: JSON.stringify({ videoId }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "course-progress"] });
      addToast("Lesson added to course!", "success");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Failed to add lesson", "error"),
  });

  const createInviteMutation = useMutation({
    mutationFn: () =>
      apiFetch<WorkspaceInviteDto>(`/api/workspaces/${workspaceId}/invites`, {
        method: "POST",
        body: JSON.stringify({
          invitedEmail: inviteEmail.trim() || null,
          role: inviteRole,
          maxUses: Number(inviteMaxUses) || 1,
          expiresInDays: 7,
        }),
      }),
    onSuccess: async (created) => {
      setInviteEmail("");
      setLatestInviteUrl(created.inviteUrl || null);
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "invites"] });
      addToast("Invite link generated!", "success");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Failed to generate invite", "error"),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (inviteId: number) =>
      apiFetch(`/api/workspaces/${workspaceId}/invites/${inviteId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "invites"] });
      addToast("Invite revoked", "info");
    },
  });

  const updateWorkspaceMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/workspaces/${workspaceId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim() || null,
          allowedEmailDomain: editDomain.trim() || null,
          brandLogoUrl: editBrandLogo.trim() || null,
          brandPrimaryColor: editBrandColor.trim() || null,
          allowedEmbedDomains: editEmbedDomains.trim() || null,
        }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "audit-logs"] });
      addToast("Workspace settings saved", "success");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Update failed", "error"),
  });

  const upgradePlanMutation = useMutation({
    mutationFn: async (targetPlan: string) => {
      const checkout = await apiFetch<BillingCheckoutResponse>(
        `/api/workspaces/${workspaceId}/billing/checkout`,
        {
          method: "POST",
          body: JSON.stringify({ targetPlan }),
        }
      );
      const res = await fetch(resolveApiUrl(checkout.webhookUrl), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-VidPulse-Signature": checkout.webhookSignature,
        },
        body: checkout.webhookPayload,
      });
      if (!res.ok) {
        throw new Error(`Billing webhook failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      await queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId, "audit-logs"] });
      addToast("Plan upgraded via verified billing webhook!", "success");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Upgrade failed", "error"),
  });

  const claimCertificateMutation = useMutation({
    mutationFn: (courseId: number) =>
      apiFetch<CourseCertificateDto>(
        `/api/workspaces/${workspaceId}/courses/${courseId}/certificate`,
        { method: "POST" }
      ),
    onSuccess: (cert) => {
      addToast("Certificate issued!", "success");
      router.push(`/certificate?code=${encodeURIComponent(cert.certificateCode)}`);
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Could not claim certificate", "error"),
  });

  const deleteWorkspaceMutation = useMutation({
    mutationFn: () => apiFetch(`/api/workspaces/${workspaceId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      addToast("Workspace deleted", "info");
      router.push("/workspaces");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Delete failed", "error"),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Lock className="mx-auto h-10 w-10 text-zinc-500" />
        <p className="mt-3 text-sm text-zinc-300">Sign in to access this private workspace.</p>
        <Link
          href={`/login?next=${encodeURIComponent(`/workspace?id=${workspaceId}`)}`}
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-zinc-500">
        Loading workspace...
      </div>
    );
  }

  if (isError || !ws) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-sm text-red-400">Workspace not found or you do not have access.</p>
        <Link
          href="/workspaces"
          className="mt-4 inline-block rounded-full bg-zinc-800 px-5 py-2 text-sm text-white"
        >
          Back to Workspaces
        </Link>
      </div>
    );
  }

  const quotaPct =
    ws.storageQuotaBytes > 0
      ? Math.min(100, Math.round((ws.usedStorageBytes / ws.storageQuotaBytes) * 100))
      : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {ws.isSuspended && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-800 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
          <div>
            <strong>Workspace Suspended:</strong>{" "}
            {ws.suspendedReason || "Uploads, invites, and playback are disabled by a platform administrator."}
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            {ws.brandLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveApiUrl(ws.brandLogoUrl)}
                alt={ws.name}
                className="h-7 w-7 rounded-lg object-cover border border-zinc-700"
              />
            ) : (
              <Building2 className="h-6 w-6 text-sky-400" style={ws.brandPrimaryColor ? { color: ws.brandPrimaryColor } : undefined} />
            )}
            <h1 className="text-2xl font-bold text-white">{ws.name}</h1>
            <span className="rounded-full bg-sky-500/15 px-3 py-0.5 text-xs font-medium text-sky-300">
              {ws.role}
            </span>
            <span className="rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-300">
              {ws.planTier} ({ws.billingStatus || "Active"})
            </span>
          </div>
          {ws.description && <p className="mt-1.5 text-sm text-zinc-400">{ws.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" /> {ws.memberCount} / {ws.maxSeats || 5} seats
            </span>
            <span className="inline-flex items-center gap-1">
              <HardDrive className="h-3.5 w-3.5" /> {formatBytes(ws.usedStorageBytes)} /{" "}
              {formatBytes(ws.storageQuotaBytes)} ({quotaPct}%)
            </span>
            {ws.allowedEmailDomain && (
              <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-zinc-300">
                @{ws.allowedEmailDomain}
              </span>
            )}
          </div>
        </div>

        {canManage && (
          <Link
            href={`/studio/upload?workspaceId=${ws.id}`}
            className="inline-flex items-center gap-2 rounded-full bg-red-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-500 transition"
          >
            <Upload className="h-4 w-4" />
            Upload Private Lesson
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div role="tablist" aria-label="Workspace sections" className="mt-6 flex flex-wrap gap-2 border-b border-zinc-800 pb-3">
        <button
          role="tab"
          aria-selected={tab === "lessons"}
          onClick={() => setTab("lessons")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
            tab === "lessons" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          }`}
        >
          <Film className="h-4 w-4" /> Lessons ({ws.videos.length})
        </button>
        <button
          role="tab"
          aria-selected={tab === "courses"}
          onClick={() => setTab("courses")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
            tab === "courses" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
          }`}
        >
          <BookOpen className="h-4 w-4" /> Courses &amp; Progress ({ws.courses.length})
        </button>
        {canManage && (
          <button
            role="tab"
            aria-selected={tab === "members"}
            onClick={() => setTab("members")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === "members" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <UserPlus className="h-4 w-4" /> Members &amp; Invites
          </button>
        )}
        {isOwner && (
          <button
            role="tab"
            aria-selected={tab === "billing"}
            onClick={() => setTab("billing")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === "billing" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <CreditCard className="h-4 w-4" /> Billing &amp; Plan
          </button>
        )}
        {canManage && (
          <button
            role="tab"
            aria-selected={tab === "audit"}
            onClick={() => setTab("audit")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === "audit" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <History className="h-4 w-4" /> Audit Logs
          </button>
        )}
        {isOwner && (
          <button
            role="tab"
            aria-selected={tab === "settings"}
            onClick={() => setTab("settings")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
              tab === "settings" ? "bg-white text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <Settings className="h-4 w-4" /> Settings
          </button>
        )}
      </div>

      {/* Tab: Lessons */}
      {tab === "lessons" && (
        <div className="mt-6">
          {ws.videos.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-center">
              <Film className="mx-auto h-10 w-10 text-zinc-600" />
              <p className="mt-3 text-sm text-zinc-400">No private lessons uploaded to this workspace yet.</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {ws.videos.map((v) => (
                <Link
                  key={v.id}
                  href={`/watch?id=${v.id}`}
                  className="group overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50 hover:border-sky-500/50 transition"
                >
                  <div className="relative aspect-video bg-zinc-950">
                    <img
                      src={resolveApiUrl(v.thumbnailUrl)}
                      alt={v.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-zinc-950/85 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
                      <Lock className="h-3 w-3" /> Private
                    </span>
                    {v.isCompleted && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-medium text-white">
                        <CheckCircle2 className="h-3 w-3" /> Completed
                      </span>
                    )}
                    {v.isScheduled && (
                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-amber-600/90 px-2.5 py-0.5 text-[11px] font-medium text-white">
                        <Clock className="h-3 w-3" /> Scheduled
                      </span>
                    )}
                  </div>
                  <div className="p-4">
                    <h3 className="font-semibold text-white group-hover:text-sky-400 line-clamp-2">
                      {v.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-400">
                      {v.categoryName} • {formatRelativeDate(v.createdAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Courses & Progress */}
      {tab === "courses" && (
        <div className="mt-6 space-y-6">
          {canManage && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createCourseMutation.mutate();
              }}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 flex flex-wrap items-end gap-3"
            >
              <div className="flex-1 min-w-[200px]">
                <label htmlFor="course-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  New Course Name
                </label>
                <input
                  id="course-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. Security & Compliance Onboarding"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label htmlFor="course-desc" className="block text-xs font-medium text-zinc-300 mb-1">
                  Description (optional)
                </label>
                <input
                  id="course-desc"
                  value={courseDesc}
                  onChange={(e) => setCourseDesc(e.target.value)}
                  placeholder="Required for new hires"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={createCourseMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500"
              >
                <Plus className="h-4 w-4" /> Create Course
              </button>
            </form>
          )}

          {ws.courses.length === 0 ? (
            <p className="text-sm text-zinc-400">No courses created in this workspace yet.</p>
          ) : (
            <div className="space-y-4">
              {ws.courses.map((c) => (
                <div key={c.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-white">{c.name}</h3>
                      {c.description && <p className="text-xs text-zinc-400">{c.description}</p>}
                      <p className="mt-1 text-xs text-sky-400">
                        {c.completedCount} / {c.lessonCount} lessons completed
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {c.lessonCount > 0 && c.completedCount === c.lessonCount && (
                        <button
                          onClick={() => claimCertificateMutation.mutate(c.id)}
                          disabled={claimCertificateMutation.isPending}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/30"
                        >
                          <Award className="h-3.5 w-3.5" /> Claim Certificate
                        </button>
                      )}
                      {canManage && (
                        <>
                          <button
                            onClick={() => setSelectedCourseId(c.id)}
                            className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
                          >
                            View Learner Progress
                          </button>
                          {ws.planTier === "Free" ? (
                            <button
                              onClick={() => setTab("billing")}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
                            >
                              <CreditCard className="h-3.5 w-3.5" /> Upgrade to Export CSV
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                downloadAuthenticatedCsv(
                                  `/api/workspaces/${ws.id}/courses/${c.id}/progress/export`,
                                  `${c.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-progress.csv`
                                ).catch((err) =>
                                  addToast(err instanceof Error ? err.message : "CSV export failed", "error")
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-600/30"
                            >
                              <Download className="h-3.5 w-3.5" /> Export CSV
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {c.lessons.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {c.lessons.map((l, idx) => (
                        <Link
                          key={l.videoId}
                          href={`/watch?id=${l.videoId}`}
                          className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2.5 hover:border-sky-500/40"
                        >
                          <span className="text-sm text-zinc-200">
                            {idx + 1}. {l.title}
                          </span>
                          {l.isCompleted ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" /> Completed
                            </span>
                          ) : (
                            <span className="text-xs text-zinc-500">Not completed</span>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}

                  {canManage && ws.videos.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-800/70">
                      <select
                        aria-label={`Select lesson to add to ${c.name}`}
                        value={lessonToAdd[c.id] ?? ws.videos[0].id}
                        onChange={(e) =>
                          setLessonToAdd((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                        }
                        className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-white"
                      >
                        {ws.videos.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.title}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() =>
                          addLessonMutation.mutate({
                            courseId: c.id,
                            videoId: lessonToAdd[c.id] ?? ws.videos[0].id,
                          })
                        }
                        className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
                      >
                        + Add Lesson
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {canManage && progressReport && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-white">
                  Learner Compliance Report — {progressReport.courseName}
                </h3>
                <span className="text-xs text-zinc-400">
                  {progressReport.totalLessons} lessons
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="py-2 pr-4">Learner</th>
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 pr-4">Completed</th>
                      <th className="py-2 pr-4">Progress %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
                    {progressReport.learners.map((l) => (
                      <tr key={l.userId}>
                        <td className="py-2.5 pr-4 font-medium">{l.name}</td>
                        <td className="py-2.5 pr-4 text-zinc-400">{l.email}</td>
                        <td className="py-2.5 pr-4">{l.role}</td>
                        <td className="py-2.5 pr-4">
                          {l.completedLessons} / {l.totalLessons}
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-emerald-400">
                          {l.completionPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Members & Invites */}
      {tab === "members" && canManage && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createInviteMutation.mutate();
            }}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4"
          >
            <h3 className="font-semibold text-white">Generate Invite Link</h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Restrict to email (optional)"
                aria-label="Restrict invite to email"
                className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                aria-label="Invite role"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              >
                <option value="Learner">Learner</option>
                <option value="Instructor">Instructor</option>
              </select>
              <input
                type="number"
                min={1}
                max={500}
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(Number(e.target.value))}
                aria-label="Max invite uses"
                className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={createInviteMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500"
            >
              {createInviteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Generate Invite
            </button>

            {latestInviteUrl && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-sky-950/30 p-3">
                <code className="text-xs text-sky-200 break-all" data-testid="generated-invite-url">
                  {latestInviteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(latestInviteUrl);
                    addToast("Invite URL copied!", "success");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1 text-xs font-medium text-white"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
            )}
          </form>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
            <h3 className="font-semibold text-white mb-3">Members ({members.length})</h3>
            <div className="divide-y divide-zinc-800/70">
              {members.map((m) => (
                <div key={m.userId} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-white">{m.name}</span>
                    <span className="ml-2 text-xs text-zinc-400">{m.email}</span>
                  </div>
                  <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {invites.length > 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
              <h3 className="font-semibold text-white mb-3">Active &amp; Past Invites</h3>
              <div className="divide-y divide-zinc-800/70 text-xs">
                {invites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-medium text-zinc-200">
                        {inv.invitedEmail || "Open Link"} ({inv.role})
                      </span>
                      <span className="ml-2 text-zinc-400">
                        {inv.usedCount}/{inv.maxUses} used
                      </span>
                      {inv.revokedAtUtc && (
                        <span className="ml-2 text-red-400">Revoked</span>
                      )}
                    </div>
                    {!inv.revokedAtUtc && (
                      <button
                        onClick={() => revokeInviteMutation.mutate(inv.id)}
                        className="text-red-400 hover:text-red-300"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Billing & Plan */}
      {tab === "billing" && isOwner && (
        <div className="mt-6 space-y-6">
          <div className="grid gap-5 md:grid-cols-3">
            {plans.map((p) => {
              const isCurrent = p.tier.toLowerCase() === ws.planTier.toLowerCase();
              return (
                <div
                  key={p.tier}
                  className={`rounded-2xl border p-6 flex flex-col justify-between ${
                    isCurrent
                      ? "border-sky-500 bg-sky-950/20"
                      : "border-zinc-800 bg-zinc-900/50"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">{p.tier}</h3>
                      {isCurrent && (
                        <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                          Current Plan
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-2xl font-bold text-white">
                      ${p.priceMonthlyUsd}
                      <span className="text-xs font-normal text-zinc-400">/month</span>
                    </p>
                    <ul className="mt-4 space-y-1.5 text-xs text-zinc-300">
                      <li>• {formatBytes(p.storageQuotaBytes)} private storage</li>
                      <li>• Up to {p.maxSeats} workspace seats</li>
                      <li>• {p.allowCsvExport ? "CSV compliance export" : "No CSV export"}</li>
                      <li>• {p.allowCustomBranding ? "Custom branding & domain embeds" : "Standard branding"}</li>
                    </ul>
                  </div>

                  {!isCurrent && p.priceMonthlyUsd > 0 && (
                    <button
                      onClick={() => upgradePlanMutation.mutate(p.tier)}
                      disabled={upgradePlanMutation.isPending}
                      className="mt-6 w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                    >
                      {upgradePlanMutation.isPending ? "Upgrading..." : `Upgrade to ${p.tier}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab: Audit Logs */}
      {tab === "audit" && canManage && (
        <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
          <h3 className="font-semibold text-white mb-4">Workspace Compliance Audit Log</h3>
          {!auditLogsData || auditLogsData.items.length === 0 ? (
            <p className="text-sm text-zinc-400">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 text-zinc-400">
                  <tr>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Actor</th>
                    <th className="py-2 pr-4">Target</th>
                    <th className="py-2 pr-4">Details</th>
                    <th className="py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
                  {auditLogsData.items.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono text-sky-300">{log.action}</td>
                      <td className="py-2.5 pr-4">{log.actorEmail}</td>
                      <td className="py-2.5 pr-4">{log.targetType} #{log.targetId}</td>
                      <td className="py-2.5 pr-4 text-zinc-400">{log.details}</td>
                      <td className="py-2.5 text-zinc-500">{formatRelativeDate(log.createdAtUtc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Settings */}
      {tab === "settings" && isOwner && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateWorkspaceMutation.mutate();
            }}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-4 max-w-2xl"
          >
            <h3 className="font-semibold text-white">Workspace Settings</h3>
            <div>
              <label htmlFor="edit-ws-name" className="block text-xs text-zinc-300 mb-1">
                Name
              </label>
              <input
                id="edit-ws-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                minLength={3}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-ws-desc" className="block text-xs text-zinc-300 mb-1">
                Description
              </label>
              <input
                id="edit-ws-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label htmlFor="edit-ws-domain" className="block text-xs text-zinc-300 mb-1">
                Allowed Email Domain (Team / Academy)
              </label>
              <input
                id="edit-ws-domain"
                value={editDomain}
                onChange={(e) => setEditDomain(e.target.value)}
                placeholder="company.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-ws-color" className="block text-xs text-zinc-300 mb-1">
                  Brand Accent Color (Team / Academy)
                </label>
                <input
                  id="edit-ws-color"
                  type="text"
                  value={editBrandColor}
                  onChange={(e) => setEditBrandColor(e.target.value)}
                  placeholder="#0ea5e9"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label htmlFor="edit-ws-embed" className="block text-xs text-zinc-300 mb-1">
                  Allowed Embed Domains (comma-separated)
                </label>
                <input
                  id="edit-ws-embed"
                  value={editEmbedDomains}
                  onChange={(e) => setEditEmbedDomains(e.target.value)}
                  placeholder="lms.company.com, portal.company.com"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label htmlFor="edit-ws-logo" className="block text-xs text-zinc-300 mb-1">
                Brand Logo URL (Team / Academy)
              </label>
              <input
                id="edit-ws-logo"
                value={editBrandLogo}
                onChange={(e) => setEditBrandLogo(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              disabled={updateWorkspaceMutation.isPending}
              className="rounded-xl bg-sky-600 px-5 py-2 text-sm font-medium text-white hover:bg-sky-500"
            >
              Save Changes
            </button>
          </form>

          <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-6 max-w-2xl">
            <h3 className="font-semibold text-red-300">Danger Zone</h3>
            <p className="mt-1 text-xs text-zinc-400">
              Permanently deletes this workspace, its courses, invites, and private videos.
            </p>
            <button
              type="button"
              onClick={() => setDeleteWsOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500"
            >
              <Trash2 className="h-4 w-4" /> Delete Workspace
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteWsOpen}
        title="Delete Workspace"
        description={`Delete "${ws.name}" and all of its private lessons and courses? This action cannot be undone.`}
        confirmLabel="Delete Workspace"
        onConfirm={() => {
          setDeleteWsOpen(false);
          deleteWorkspaceMutation.mutate();
        }}
        onCancel={() => setDeleteWsOpen(false)}
      />
    </div>
  );
}
