"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Settings,
  Shield,
  Trash2,
  UploadCloud,
  User,
} from "lucide-react";
import {
  apiFetch,
  clearAuthSession,
  formatRelativeDate,
  getFallbackRefreshToken,
  resolveApiUrl,
  uploadWithProgress,
} from "@/lib/api";
import type { SessionDto, UserDto } from "@/lib/types";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const setUser = useAuthStore((s) => s.setUser);
  const addToast = useUiStore((s) => s.addToast);

  const [tab, setTab] = useState<"profile" | "security" | "danger">("profile");

  // Profile form state
  const [name, setName] = useState("");
  const [userName, setUserName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarProgress, setAvatarProgress] = useState<number | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Delete account state
  const [deletePassword, setDeletePassword] = useState("");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || "");
      setUserName(user.userName || "");
      setBio(user.bio || "");
      setAvatarUrl(user.avatarUrl || "");
    }
  }, [user]);

  const {
    data: sessions = [],
    isLoading: sessionsLoading,
    refetch: refetchSessions,
  } = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => {
      const rt = getFallbackRefreshToken();
      const qs = rt ? `?currentRefreshToken=${encodeURIComponent(rt)}` : "";
      return apiFetch<SessionDto[]>(`/api/auth/sessions${qs}`);
    },
    enabled: !!user && tab === "security",
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: number) =>
      apiFetch(`/api/auth/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] });
      addToast("Session revoked", "info");
    },
    onError: (err) =>
      addToast(
        err instanceof Error ? err.message : "Could not revoke session",
        "error"
      ),
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () => {
      const rt = getFallbackRefreshToken();
      const qs = rt ? `?currentRefreshToken=${encodeURIComponent(rt)}` : "";
      return apiFetch<{ revokedCount: number }>(`/api/auth/sessions${qs}`, {
        method: "DELETE",
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] });
      addToast(
        `Signed out ${res.revokedCount} other session${res.revokedCount === 1 ? "" : "s"}`,
        "success"
      );
    },
    onError: () => addToast("Failed to sign out other devices", "error"),
  });

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    try {
      setAvatarProgress(0);
      const res = await uploadWithProgress("image", file, (pct) =>
        setAvatarProgress(pct)
      );
      setAvatarUrl(res.url);
      addToast("Avatar uploaded! Click Save Profile to apply.", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Avatar upload failed",
        "error"
      );
    } finally {
      setAvatarProgress(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiFetch<UserDto>("/api/users/me", {
        method: "PUT",
        body: JSON.stringify({
          name: name.trim(),
          userName: userName.trim(),
          bio: bio.trim(),
          avatarUrl: avatarUrl.trim(),
        }),
      });
      setUser(updated);
      addToast("Profile updated!", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Could not update profile",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast("New passwords do not match.", "error");
      return;
    }
    if (newPassword.length < 6) {
      addToast("New password must be at least 6 characters.", "error");
      return;
    }
    setChangingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword,
          newPassword,
          currentRefreshToken: getFallbackRefreshToken(),
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      refetchSessions();
      addToast(res.message || "Password updated!", "success");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Password change failed",
        "error"
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await apiFetch("/api/users/me", {
        method: "DELETE",
        body: JSON.stringify({ password: deletePassword }),
      });
      setConfirmDeleteOpen(false);
      clearAuthSession();
      setUser(null);
      queryClient.clear();
      addToast("Your account has been permanently deleted.", "info");
      router.push("/");
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : "Account deletion failed",
        "error"
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading settings...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <Settings className="mx-auto mb-3 h-10 w-10 text-red-500" />
        <h1 className="text-xl font-bold text-white">Account Settings</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Please sign in to manage your profile, password, and active sessions.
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
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <Settings className="w-6 h-6 text-red-500" />
            Account Settings
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Manage your VidPulse profile, password, and active sessions
          </p>
        </div>
        {user.channelId && (
          <Link
            href={`/channel?id=${user.channelId}`}
            className="rounded-full border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            View Channel
          </Link>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-zinc-800 pb-3 overflow-x-auto">
        <button
          onClick={() => setTab("profile")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "profile"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <User className="w-4 h-4" />
          Profile
        </button>
        <button
          onClick={() => setTab("security")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "security"
              ? "bg-zinc-800 text-white"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Shield className="w-4 h-4" />
          Security &amp; Sessions
        </button>
        <button
          onClick={() => setTab("danger")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === "danger"
              ? "bg-red-950/70 text-red-300"
              : "text-zinc-400 hover:text-red-300"
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Danger Zone
        </button>
      </div>

      {/* Profile Tab */}
      {tab === "profile" && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
        >
          <div className="flex items-center gap-4">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolveApiUrl(avatarUrl)}
                alt={name}
                className="h-16 w-16 rounded-full object-cover border border-zinc-700"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-600 to-rose-700 text-xl font-bold text-white uppercase">
                {(name || user.name).slice(0, 2)}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800">
                <UploadCloud className="w-4 h-4 text-sky-400" />
                {avatarProgress !== null
                  ? `Uploading... ${avatarProgress}%`
                  : "Upload Avatar"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                />
              </label>
              <p className="text-[11px] text-zinc-500">
                JPG, PNG, WebP, or GIF up to 5 MB
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-name"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Display Name
              </label>
              <input
                id="settings-name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="settings-username"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Username
              </label>
              <input
                id="settings-username"
                required
                minLength={3}
                maxLength={30}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-bio"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Bio
            </label>
            <textarea
              id="settings-bio"
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell viewers a little about yourself..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile || avatarProgress !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Profile
          </button>
        </form>
      )}

      {/* Security & Sessions Tab */}
      {tab === "security" && (
        <div className="space-y-6">
          <form
            onSubmit={handleChangePassword}
            className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <KeyRound className="w-4 h-4 text-red-400" />
              Change Password
            </h2>

            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  New Password
                </label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={changingPassword}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {changingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
              Update Password
            </button>
          </form>

          {/* Active Sessions */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Monitor className="w-4 h-4 text-sky-400" />
                  Active Sessions
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Devices currently signed in to your account
                </p>
              </div>
              {sessions.length > 1 && (
                <button
                  onClick={() => revokeOthersMutation.mutate()}
                  disabled={revokeOthersMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-red-400 hover:bg-red-950/40"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out other devices
                </button>
              )}
            </div>

            {sessionsLoading ? (
              <p className="text-xs text-zinc-500">Loading active sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-zinc-500">No active sessions found.</p>
            ) : (
              <div className="divide-y divide-zinc-800/80 rounded-xl border border-zinc-800 bg-zinc-950/60">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-medium text-zinc-200 truncate max-w-md">
                          {s.deviceInfo}
                        </p>
                        {s.isCurrent && (
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Current
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Signed in {formatRelativeDate(s.createdAtUtc)}
                        {s.ipAddress ? ` • ${s.ipAddress}` : ""}
                      </p>
                    </div>
                    {!s.isCurrent && (
                      <button
                        onClick={() => revokeSessionMutation.mutate(s.id)}
                        className="rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:border-red-800 hover:text-red-400"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Danger Zone Tab */}
      {tab === "danger" && (
        <div className="rounded-2xl border border-red-900/60 bg-red-950/20 p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-red-300">
            <Trash2 className="w-4 h-4" />
            Delete Account
          </h2>
          <p className="text-sm text-zinc-300">
            Permanently delete your VidPulse account, channel, uploaded videos,
            comments, watch history, and playlists. This action cannot be undone.
          </p>
          <div className="max-w-sm">
            <label
              htmlFor="delete-account-password"
              className="mb-1.5 block text-xs font-medium text-zinc-300"
            >
              Confirm your password
            </label>
            <input
              id="delete-account-password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full rounded-xl border border-red-900/60 bg-zinc-950 px-3.5 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={!deletePassword.trim()}
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            Delete My Account
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Permanently delete your account?"
        description="All of your videos, comments, playlists, watch history, and channel data will be erased forever."
        confirmLabel="Yes, Delete Account"
        isLoading={deletingAccount}
        onConfirm={handleDeleteAccount}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
