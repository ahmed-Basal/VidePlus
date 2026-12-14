"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Activity,
  Building2,
  FolderPlus,
  Mail,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  Users,
  Edit2,
  Check,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { AdminTenantsOverviewDto, AdminUserDto, CategoryDto } from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

interface HealthResponse {
  status: string;
  database?: string;
  emailProvider?: string;
  emailConfigured?: boolean;
  blobConfigured?: boolean;
}

interface EmailTestResponse {
  sent: boolean;
  mode: string;
  messageId?: string | null;
  error?: string | null;
}

const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters")
    .max(50, "Category name is too long"),
});

type CategoryFormValues = z.infer<typeof categorySchema>;

const AVAILABLE_ROLES = ["User", "Moderator", "Admin"] as const;

export default function AdminPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<"users" | "categories" | "tenants" | "email">("users");
  const [search, setSearch] = useState("");
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [testEmailResult, setTestEmailResult] = useState<EmailTestResponse | null>(null);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "user"; id: number; label: string }
    | { kind: "category"; id: number; label: string }
    | null
  >(null);

  const isAdmin = user?.roles?.includes("Admin") ?? false;

  const {
    data: users = [],
    isLoading: usersLoading,
    isError: usersError,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: ["admin", "users", search],
    queryFn: () => {
      const qs = search ? `?search=${encodeURIComponent(search)}` : "";
      return apiFetch<AdminUserDto[]>(`/api/admin/users${qs}`);
    },
    enabled: isAdmin && tab === "users",
  });

  const {
    data: categories = [],
    isLoading: catsLoading,
    isError: catsError,
    refetch: refetchCats,
  } = useQuery({
    queryKey: ["categories"],
    queryFn: () => apiFetch<CategoryDto[]>("/api/categories"),
    enabled: isAdmin && tab === "categories",
  });

  const { data: health, isLoading: healthLoading, refetch: refetchHealth } = useQuery({
    queryKey: ["admin", "health"],
    queryFn: () => apiFetch<HealthResponse>("/health"),
    enabled: isAdmin && tab === "email",
  });

  const { data: tenantsOverview, isLoading: tenantsLoading } = useQuery({
    queryKey: ["admin", "tenants"],
    queryFn: () => apiFetch<AdminTenantsOverviewDto>("/api/admin/tenants"),
    enabled: isAdmin && tab === "tenants",
  });

  const suspendTenantMutation = useMutation({
    mutationFn: ({ id, suspend }: { id: number; suspend: boolean }) =>
      apiFetch(`/api/admin/tenants/${id}/${suspend ? "suspend" : "unsuspend"}`, {
        method: "POST",
        body: suspend ? JSON.stringify({ reason: "Suspended by platform administrator" }) : undefined,
      }),
    onSuccess: async (_res, vars) => {
      await queryClient.invalidateQueries({ queryKey: ["admin", "tenants"] });
      addToast(vars.suspend ? "Workspace suspended" : "Workspace unsuspended", "info");
    },
    onError: (err) => addToast(err instanceof Error ? err.message : "Action failed", "error"),
  });

  const testEmailMutation = useMutation({
    mutationFn: (toEmail: string) =>
      apiFetch<EmailTestResponse>("/api/admin/email/test", {
        method: "POST",
        body: JSON.stringify({ toEmail }),
      }),
    onSuccess: (res) => {
      setTestEmailResult(res);
      addToast(
        res.sent ? `Test email sent (${res.mode})` : `Processed in ${res.mode} mode`,
        res.sent ? "success" : "info"
      );
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Failed to send test email",
        "error"
      ),
  });

  const toggleRoleMutation = useMutation({
    mutationFn: ({ userId, roles }: { userId: number; roles: string[] }) =>
      apiFetch(`/api/admin/users/${userId}/roles`, {
        method: "PUT",
        body: JSON.stringify({ roles }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      addToast("User roles updated", "success");
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Failed to update roles",
        "error"
      ),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: number) =>
      apiFetch(`/api/admin/users/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      addToast("User deleted", "info");
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Failed to delete user",
        "error"
      ),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
  });

  const onCreateCategory = async (values: CategoryFormValues) => {
    try {
      await apiFetch("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify(values),
      });
      reset();
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      addToast("Category created", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Failed to create category",
        "error"
      );
    }
  };

  const handleRenameCategory = async (id: number) => {
    const trimmed = editingCatName.trim();
    if (trimmed.length < 2) {
      addToast("Category name must be at least 2 characters", "error");
      return;
    }
    try {
      await apiFetch(`/api/admin/categories/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name: trimmed }),
      });
      setEditingCatId(null);
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      addToast("Category updated", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Failed to update category",
        "error"
      );
    }
  };

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/admin/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      addToast("Category deleted", "info");
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Cannot delete category in use",
        "error"
      ),
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading Admin Console...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <ShieldCheck className="mx-auto w-10 h-10 text-amber-400 mb-3" />
        <h1 className="text-xl font-bold text-white">Admin Access Required</h1>
        <p className="mt-2 text-sm text-zinc-400">
          You must be signed in with the Admin role to view this page.
        </p>
        <Link
          href="/"
          className="mt-5 inline-block rounded-full bg-zinc-800 px-6 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
          <ShieldCheck className="w-5 h-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-white">Admin Console</h1>
          <p className="text-xs text-zinc-400">
            Manage user roles, moderation permissions, and categories
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-zinc-800 pb-3">
        <button
          onClick={() => setTab("users")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "users"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Users className="w-4 h-4" />
          Users &amp; Roles
        </button>
        <button
          onClick={() => setTab("categories")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "categories"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Tag className="w-4 h-4" />
          Categories
        </button>
        <button
          onClick={() => setTab("tenants")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "tenants"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Building2 className="w-4 h-4" />
          SaaS Tenants
        </button>
        <button
          onClick={() => {
            setTab("email");
            if (!testEmail && user?.email) setTestEmail(user.email);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "email"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Mail className="w-4 h-4" />
          Email &amp; Health
        </button>
      </div>

      {/* Users Tab */}
      {tab === "users" && (
        <div className="space-y-4">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-10 pr-4 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          {usersLoading ? (
            <div className="py-12 text-center text-sm text-zinc-500">
              Loading users...
            </div>
          ) : usersError ? (
            <div className="rounded-2xl border border-red-900/50 bg-red-950/20 p-8 text-center">
              <p className="text-sm text-red-300">Could not load users list.</p>
              <button
                onClick={() => refetchUsers()}
                className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/30">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-800 bg-zinc-900/70 text-xs uppercase text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Videos</th>
                    <th className="px-4 py-3">Roles</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-zinc-900/50">
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{u.name}</p>
                        <p className="text-xs text-zinc-400">
                          {u.email} (@{u.userName})
                        </p>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">
                        {u.channelName || "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{u.videoCount}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {AVAILABLE_ROLES.map((role) => {
                            const hasRole = u.roles.includes(role);
                            return (
                              <button
                                key={role}
                                disabled={
                                  u.isCurrentAdmin && role === "Admin"
                                }
                                onClick={() => {
                                  const next = hasRole
                                    ? u.roles.filter((r) => r !== role)
                                    : [...u.roles, role];
                                  toggleRoleMutation.mutate({
                                    userId: u.id,
                                    roles: next.length ? next : ["User"],
                                  });
                                }}
                                className={`rounded-full px-2.5 py-0.5 text-xs font-medium border transition ${
                                  hasRole
                                    ? role === "Admin"
                                      ? "bg-amber-500/20 border-amber-500/40 text-amber-300"
                                      : "bg-sky-500/20 border-sky-500/40 text-sky-300"
                                    : "bg-zinc-950 border-zinc-800 text-zinc-500 hover:text-zinc-300"
                                } disabled:opacity-50`}
                              >
                                {role}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!u.isCurrentAdmin && (
                          <button
                            onClick={() =>
                              setPendingDelete({
                                kind: "user",
                                id: u.id,
                                label: u.email,
                              })
                            }
                            className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-950 hover:text-red-400"
                            title="Delete user"
                            aria-label={`Delete user ${u.email}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Categories Tab */}
      {tab === "categories" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmit(onCreateCategory)}
            className="h-fit space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FolderPlus className="w-4 h-4 text-amber-400" />
              Add Category
            </h2>
            <div>
              <input
                {...register("name")}
                placeholder="e.g. Science & Tech"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.name.message}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-amber-500 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              Create Category
            </button>
          </form>

          <div className="lg:col-span-2 rounded-2xl border border-zinc-800 bg-zinc-900/30 divide-y divide-zinc-800/70">
            {catsLoading ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                Loading categories...
              </div>
            ) : catsError ? (
              <div className="p-8 text-center">
                <p className="text-sm text-red-300">Could not load categories.</p>
                <button
                  onClick={() => refetchCats()}
                  className="mt-3 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  Retry
                </button>
              </div>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  {editingCatId === cat.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-white"
                      />
                      <button
                        onClick={() => handleRenameCategory(cat.id)}
                        className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingCatId(null)}
                        className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="font-medium text-white">{cat.name}</p>
                        <p className="text-xs text-zinc-500">
                          {cat.videoCount ?? 0} videos
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditingCatName(cat.name);
                          }}
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                          aria-label={`Edit category ${cat.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() =>
                            setPendingDelete({
                              kind: "category",
                              id: cat.id,
                              label: cat.name,
                            })
                          }
                          className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-950 hover:text-red-400"
                          aria-label={`Delete category ${cat.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
      {/* Email & Health Diagnostics Tab */}
      {/* SaaS Tenants Tab */}
      {tab === "tenants" && (
        <div className="space-y-6">
          {tenantsLoading ? (
            <div className="py-12 text-center text-sm text-zinc-500">Loading SaaS tenants...</div>
          ) : tenantsOverview ? (
            <>
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <p className="text-xs text-zinc-400">Total Workspaces</p>
                  <p className="mt-1 text-2xl font-bold text-white">{tenantsOverview.totalWorkspaces}</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <p className="text-xs text-zinc-400">Paid Workspaces</p>
                  <p className="mt-1 text-2xl font-bold text-sky-400">{tenantsOverview.paidWorkspaces}</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <p className="text-xs text-zinc-400">Estimated MRR</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-400">${tenantsOverview.estimatedMrrUsd}/mo</p>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                  <p className="text-xs text-zinc-400">Suspended Tenants</p>
                  <p className="mt-1 text-2xl font-bold text-red-400">{tenantsOverview.suspendedWorkspaces}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/40">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Workspace</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Seats</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 text-zinc-200">
                    {tenantsOverview.tenants.map((t) => (
                      <tr key={t.id}>
                        <td className="px-4 py-3 font-medium text-white">{t.name}</td>
                        <td className="px-4 py-3 text-zinc-400">{t.ownerEmail}</td>
                        <td className="px-4 py-3">{t.planTier} ({t.billingStatus})</td>
                        <td className="px-4 py-3">{t.memberCount} / {t.maxSeats}</td>
                        <td className="px-4 py-3">
                          {t.isSuspended ? (
                            <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-red-300">Suspended</span>
                          ) : (
                            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">Active</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() =>
                              suspendTenantMutation.mutate({ id: t.id, suspend: !t.isSuspended })
                            }
                            className={`rounded-lg px-3 py-1 text-xs font-medium ${
                              t.isSuspended
                                ? "bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30"
                                : "bg-red-600/20 text-red-300 hover:bg-red-600/30"
                            }`}
                          >
                            {t.isSuspended ? "Unsuspend" : "Suspend"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      )}

      {tab === "email" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="w-4 h-4 text-emerald-400" />
                API Health &amp; Providers
              </h2>
              <button
                onClick={() => refetchHealth()}
                className="rounded-lg border border-zinc-700 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Refresh
              </button>
            </div>
            {healthLoading ? (
              <p className="text-xs text-zinc-500">Checking backend health...</p>
            ) : health ? (
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-zinc-950/70 p-3">
                  <dt className="text-zinc-500">API Status</dt>
                  <dd className="mt-1 font-semibold text-emerald-400">{health.status}</dd>
                </div>
                <div className="rounded-xl bg-zinc-950/70 p-3">
                  <dt className="text-zinc-500">Database</dt>
                  <dd className="mt-1 font-semibold text-zinc-100">{health.database ?? "Connected"}</dd>
                </div>
                <div className="rounded-xl bg-zinc-950/70 p-3">
                  <dt className="text-zinc-500">Email Provider</dt>
                  <dd className="mt-1 font-semibold text-zinc-100">
                    {health.emailProvider} ({health.emailConfigured ? "Configured" : "DryRun"})
                  </dd>
                </div>
                <div className="rounded-xl bg-zinc-950/70 p-3">
                  <dt className="text-zinc-500">Blob Storage</dt>
                  <dd className="mt-1 font-semibold text-zinc-100">
                    {health.blobConfigured ? "Azure Blob" : "Local / Fallback"}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-red-400">Unable to reach /health endpoint.</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (testEmail.trim()) testEmailMutation.mutate(testEmail.trim());
            }}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Mail className="w-4 h-4 text-amber-400" />
              Test Transactional Email Delivery
            </h2>
            <div>
              <label htmlFor="admin-test-email" className="mb-1.5 block text-xs text-zinc-400">
                Recipient Email
              </label>
              <input
                id="admin-test-email"
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={testEmailMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {testEmailMutation.isPending ? "Sending..." : "Send Test Email"}
            </button>
            {testEmailResult && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300 space-y-1">
                <p>
                  <strong className="text-white">Mode:</strong> {testEmailResult.mode}
                </p>
                <p>
                  <strong className="text-white">Delivered:</strong>{" "}
                  {testEmailResult.sent ? "Yes" : "No (DryRun / Error)"}
                </p>
                {testEmailResult.messageId && (
                  <p className="truncate">
                    <strong className="text-white">Message ID:</strong> {testEmailResult.messageId}
                  </p>
                )}
                {testEmailResult.error && (
                  <p className="text-red-400">{testEmailResult.error}</p>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        title={pendingDelete?.kind === "user" ? "Delete user?" : "Delete category?"}
        description={
          pendingDelete?.kind === "user"
            ? `Permanently delete user ${pendingDelete.label} and all their videos, playlists, and comments?`
            : `Delete category "${pendingDelete?.label ?? ""}"?`
        }
        confirmLabel={pendingDelete?.kind === "user" ? "Delete User" : "Delete Category"}
        isLoading={deleteUserMutation.isPending || deleteCategoryMutation.isPending}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === "user") {
            deleteUserMutation.mutate(pendingDelete.id);
          } else {
            deleteCategoryMutation.mutate(pendingDelete.id);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
