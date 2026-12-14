"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { VideoForm } from "@/components/VideoForm";
import { useAuthStore } from "@/stores/useAuthStore";

function EditVideoContent() {
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);
  const queryId = searchParams.get("id");
  const [resolvedId, setResolvedId] = useState<number | null>(() => {
    const n = Number(queryId);
    return Number.isInteger(n) && n > 0 ? n : null;
  });
  const [checkedPathname, setCheckedPathname] = useState(() => !!queryId);

  useEffect(() => {
    const n = Number(queryId);
    if (Number.isInteger(n) && n > 0) {
      setResolvedId(n);
      setCheckedPathname(true);
      return;
    }

    if (typeof window !== "undefined") {
      const match = window.location.pathname.match(/\/studio\/edit\/(\d+)/);
      if (match) {
        setResolvedId(Number(match[1]));
      }
      setCheckedPathname(true);
    }
  }, [queryId]);

  if (authLoading || !checkedPathname) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-zinc-500">
        Loading editor...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-white">Edit Video</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Please sign in to edit your videos.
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

  if (!resolvedId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-zinc-400">Video ID is missing.</p>
        <Link
          href="/studio"
          className="mt-4 inline-block rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500"
        >
          Back to Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-white">Edit Video</h1>
      <VideoForm editVideoId={resolvedId} />
    </div>
  );
}

export default function EditVideoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-zinc-500">
          Loading editor...
        </div>
      }
    >
      <EditVideoContent />
    </Suspense>
  );
}
