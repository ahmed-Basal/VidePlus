"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Loader2, Lock } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useUiStore } from "@/stores/useUiStore";

function InvitePageContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const addToast = useUiStore((s) => s.addToast);

  const queryToken = searchParams.get("token");
  const [token, setToken] = useState<string>(() => queryToken?.trim() || "");

  useEffect(() => {
    if (queryToken?.trim()) {
      setToken(queryToken.trim());
      return;
    }
    if (typeof window !== "undefined") {
      const m = window.location.pathname.match(/^\/invite\/([^/]+)/);
      if (m) setToken(decodeURIComponent(m[1]));
    }
  }, [queryToken]);

  const acceptMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ workspaceId: number; workspaceName: string; role: string; alreadyMember: boolean }>(
        "/api/workspaces/invites/accept",
        {
          method: "POST",
          body: JSON.stringify({ token }),
        }
      ),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      addToast(`Joined ${res.workspaceName} as ${res.role}!`, "success");
      router.push(`/workspace?id=${res.workspaceId}`);
    },
    onError: (err) => {
      addToast(err instanceof Error ? err.message : "Could not accept invitation", "error");
    },
  });

  if (authLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-zinc-500">
        Loading invitation...
      </div>
    );
  }

  if (!token) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Invitation token is missing.</p>
        <Link href="/workspaces" className="mt-4 inline-block text-sm text-sky-400 hover:underline">
          Go to Workspaces
        </Link>
      </div>
    );
  }

  if (!user) {
    const nextUrl = `/invite?token=${encodeURIComponent(token)}`;
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8">
          <Lock className="mx-auto h-10 w-10 text-sky-400" />
          <h1 className="mt-4 text-xl font-bold text-white">Workspace Invitation</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Sign in or create an account to accept this private workspace invitation.
          </p>
          <Link
            href={`/login?next=${encodeURIComponent(nextUrl)}`}
            className="mt-6 inline-block rounded-full bg-red-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-red-500"
          >
            Sign in to Accept
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8">
        <Building2 className="mx-auto h-10 w-10 text-sky-400" />
        <h1 className="mt-4 text-xl font-bold text-white">Accept Workspace Invitation</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Signed in as <span className="text-zinc-200 font-medium">{user.email}</span>
        </p>
        <button
          onClick={() => acceptMutation.mutate()}
          disabled={acceptMutation.isPending}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-sky-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
        >
          {acceptMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          Accept &amp; Join Workspace
        </button>
      </div>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-zinc-500">
          Loading invitation...
        </div>
      }
    >
      <InvitePageContent />
    </Suspense>
  );
}
